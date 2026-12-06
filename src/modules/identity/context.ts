import type { PermissionKey } from "@/domain/permissions";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import type { AccessContext } from "@/server/policy/can";

// What an access context is built from. Shared with the session lookup, which
// reads it in the same statement as the session (auth.ts).
export const accessContextSelect = {
  id: true,
  userType: true,
  status: true,
  clientUser: {
    select: {
      fullName: true,
      customerId: true,
      allBuildings: true,
      buildings: { select: { buildingId: true } },
      // The people of an archived customer can no longer use the portal.
      customer: { select: { archivedAt: true } },
    },
  },
  roleAssignments: {
    where: { revokedAt: null },
    select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
  },
} satisfies Prisma.UserSelect;
type ContextSource = Prisma.UserGetPayload<{ select: typeof accessContextSelect }>;

// Builds the access context of an active user from the database:
// the union of the permissions of every role assignment that is not revoked.
export async function loadAccessContext(db: PrismaClient | Tx, userId: string): Promise<AccessContext | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: accessContextSelect });
  return user ? toAccessContext(user) : null;
}

export function toAccessContext(user: ContextSource): AccessContext | null {
  if (user.status !== "active") return null;
  if (user.clientUser?.customer.archivedAt) return null;

  const permissions = new Set<PermissionKey>();
  for (const assignment of user.roleAssignments) {
    for (const rp of assignment.role.permissions) permissions.add(rp.permission.key as PermissionKey);
  }
  const base = { userId: user.id, userType: user.userType as AccessContext["userType"], permissions };
  if (base.userType !== "client") return base;
  // A client account without its profile can reach nothing: no customer, no building.
  if (!user.clientUser) return { ...base, buildingIds: [] };
  return {
    ...base,
    customerId: user.clientUser.customerId,
    buildingIds: user.clientUser.allBuildings ? "all" : user.clientUser.buildings.map((entry) => entry.buildingId),
  };
}
