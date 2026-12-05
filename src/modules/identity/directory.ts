import type { PermissionKey } from "@/domain/permissions";
import { prisma, type Tx } from "@/server/db";
import { can, type AccessContext } from "@/server/policy/can";

// Questions other modules ask about people, answered without handing out the tables.

// Active users whose roles grant the permission (who to notify, who may be assigned).
export async function listActiveUserIdsWithPermission(tx: Tx, permission: PermissionKey): Promise<string[]> {
  const holders = await tx.user.findMany({
    where: {
      status: "active",
      roleAssignments: {
        some: { revokedAt: null, role: { permissions: { some: { permission: { key: permission } } } } },
      },
    },
    select: { id: true },
  });
  return holders.map((holder) => holder.id);
}

// Employee accounts by status, or null when the caller may not manage accounts.
export async function getEmployeeFigures(ctx: AccessContext) {
  if (!can(ctx, "account.manage_employees") && !can(ctx, "account.manage_admins")) return null;
  const rows = await prisma.user.groupBy({ by: ["status"], where: { userType: "internal" }, _count: true });
  const count = (status: string) => rows.find((row) => row.status === status)?._count ?? 0;
  return { active: count("active"), invited: count("invited"), deactivated: count("deactivated") };
}
