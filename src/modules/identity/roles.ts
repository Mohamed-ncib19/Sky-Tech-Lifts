import { PERMISSION_KEYS, ROLES, ROLE_KEYS, type PermissionKey, type RoleKey } from "@/domain/permissions";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";

// Which role holds which permission (RBAC-02, P1-020). For holders of
// "role.manage". A change applies from the next request of every person.

// The portal is a separate world: its two permissions belong to the client
// role and to no other, and the client role holds nothing else.
const PORTAL: PermissionKey[] = ["portal.access", "maintenance.request.submit"];
// The Super Admin can never lose the means to undo a mistake.
const KEPT_BY_SUPER_ADMIN: PermissionKey[] = ["role.manage", "account.manage_admins", "system.settings.manage"];

export async function getRoleMatrix(ctx: AccessContext) {
  if (!can(ctx, "role.manage")) throw new ForbiddenError();
  const roles = await prisma.role.findMany({ select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } });
  return ROLE_KEYS.map((key) => ({
    key,
    name: ROLES[key],
    editable: key !== "client",
    permissions: (roles.find((role) => role.key === key)?.permissions ?? []).map((row) => row.permission.key as PermissionKey),
  }));
}

export async function setRolePermissions(ctx: AccessContext, roleKey: string, wanted: string[]) {
  if (!can(ctx, "role.manage")) throw new ForbiddenError();
  if (!ROLE_KEYS.includes(roleKey as RoleKey)) throw new ValidationError("role_unknown", "Unknown role.");
  if (roleKey === "client") throw new ValidationError("role_fixed", "The client role is fixed: it holds the portal and nothing else.");
  const keys = [...new Set(wanted)].filter((key): key is PermissionKey => PERMISSION_KEYS.includes(key as PermissionKey));
  if (keys.some((key) => PORTAL.includes(key))) throw new ValidationError("portal_only", "The portal permissions belong to the client role only.");
  if (roleKey === "super_admin" && KEPT_BY_SUPER_ADMIN.some((key) => !keys.includes(key))) {
    throw new ValidationError("super_admin_locked", "The Super Admin always keeps roles, administrator accounts and system settings.");
  }
  await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUniqueOrThrow({ where: { key: roleKey }, select: { id: true, permissions: { select: { permissionId: true, permission: { select: { key: true } } } } } });
    const current = role.permissions.map((row) => row.permission.key);
    const added = keys.filter((key) => !current.includes(key));
    const removed = role.permissions.filter((row) => !keys.includes(row.permission.key as PermissionKey));
    if (added.length === 0 && removed.length === 0) return;
    if (removed.length > 0) await tx.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: { in: removed.map((row) => row.permissionId) } } });
    if (added.length > 0) {
      const permissions = await tx.permission.findMany({ where: { key: { in: added } }, select: { id: true } });
      await tx.rolePermission.createMany({ data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })), skipDuplicates: true });
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "role.permissions_changed",
      entityType: "role",
      entityId: role.id,
      changes: { role: roleKey, added, removed: removed.map((row) => row.permission.key) },
    });
  });
}
