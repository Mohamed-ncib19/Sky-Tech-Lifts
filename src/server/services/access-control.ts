import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLES, type PermissionKey, type RoleKey } from "@/domain/permissions";
import type { PrismaClient } from "@/generated/prisma/client";

// Brings roles and permissions in the database in line with the code catalogue.
// A role receives its default permissions only when it has none yet, so a matrix
// customised by a Super Admin survives later runs.
export async function syncAccessControl(db: PrismaClient): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const [key, description] of Object.entries(PERMISSIONS)) {
      await tx.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
    }
    const permissionIds = new Map((await tx.permission.findMany()).map((p) => [p.key as PermissionKey, p.id]));

    for (const [key, name] of Object.entries(ROLES)) {
      const role = await tx.role.upsert({ where: { key }, update: { name }, create: { key, name, isSystem: true } });
      const existing = await tx.rolePermission.count({ where: { roleId: role.id } });
      if (existing > 0) continue;
      await tx.rolePermission.createMany({
        data: DEFAULT_ROLE_PERMISSIONS[key as RoleKey].map((permission) => ({
          roleId: role.id,
          permissionId: permissionIds.get(permission)!,
        })),
      });
    }
  });
}
