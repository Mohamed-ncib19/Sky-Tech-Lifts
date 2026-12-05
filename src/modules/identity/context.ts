import type { PermissionKey } from "@/domain/permissions";
import type { PrismaClient } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import type { AccessContext } from "@/server/policy/can";

// Builds the access context of an active user from the database:
// the union of the permissions of every role assignment that is not revoked.
export async function loadAccessContext(db: PrismaClient | Tx, userId: string): Promise<AccessContext | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      userType: true,
      status: true,
      roleAssignments: {
        where: { revokedAt: null },
        select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
      },
    },
  });
  if (!user || user.status !== "active") return null;

  const permissions = new Set<PermissionKey>();
  for (const assignment of user.roleAssignments) {
    for (const rp of assignment.role.permissions) permissions.add(rp.permission.key as PermissionKey);
  }
  return { userId: user.id, userType: user.userType as AccessContext["userType"], permissions };
}
