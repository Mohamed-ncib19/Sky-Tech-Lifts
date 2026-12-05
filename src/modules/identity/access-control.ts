import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLES, type PermissionKey, type RoleKey } from "@/domain/permissions";
import type { PrismaClient } from "@/generated/prisma/client";

// Brings roles and permissions in the database in line with the code catalogue.
// A role receives its full default set only when it has no permissions yet, so a
// matrix customised by a Super Admin survives later runs. A permission that is new
// to the catalogue is granted to the roles whose default set includes it.
export async function syncAccessControl(db: PrismaClient): Promise<void> {
  await db.$transaction(async (tx) => {
    const known = new Set((await tx.permission.findMany({ select: { key: true } })).map((p) => p.key));
    const added = (Object.keys(PERMISSIONS) as PermissionKey[]).filter((key) => !known.has(key));
    for (const [key, description] of Object.entries(PERMISSIONS)) {
      await tx.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
    }
    const permissionIds = new Map((await tx.permission.findMany()).map((p) => [p.key as PermissionKey, p.id]));

    for (const [key, name] of Object.entries(ROLES)) {
      const role = await tx.role.upsert({ where: { key }, update: { name }, create: { key, name, isSystem: true } });
      const existing = await tx.rolePermission.count({ where: { roleId: role.id } });
      const defaults = DEFAULT_ROLE_PERMISSIONS[key as RoleKey];
      const toGrant = existing > 0 ? defaults.filter((permission) => added.includes(permission)) : defaults;
      await tx.rolePermission.createMany({
        skipDuplicates: true,
        data: toGrant.map((permission) => ({
          roleId: role.id,
          permissionId: permissionIds.get(permission)!,
        })),
      });
    }
  });
}
