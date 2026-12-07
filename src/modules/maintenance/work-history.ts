import { OPEN_INTERVENTION_STATUSES } from "@/domain/maintenance-intervention";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { managesAccounts } from "@/server/policy/accounts";
import type { AccessContext } from "@/server/policy/can";

// The maintenance visits a person holds (CHF-09) and what became of the
// reports they submitted: approved, or returned (rejected or more asked).
export async function summarizeVisitsOf(ctx: AccessContext, userId: string) {
  if (!managesAccounts(ctx)) throw new ForbiddenError();
  const [visits, reports] = await Promise.all([
    prisma.maintenanceIntervention.groupBy({
      by: ["status"],
      where: { assignments: { some: { assigneeId: userId, endedAt: null } } },
      _count: { _all: true },
    }),
    prisma.maintenanceInterventionReport.groupBy({ by: ["status"], where: { submittedById: userId }, _count: { _all: true } }),
  ]);
  const count = (rows: { status: string; _count: { _all: number } }[], statuses: readonly string[]) =>
    rows.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
  return {
    total: visits.reduce((sum, row) => sum + row._count._all, 0),
    completed: count(visits, ["completed"]),
    open: count(visits, OPEN_INTERVENTION_STATUSES),
    reportsApproved: count(reports, ["approved"]),
    reportsReturned: count(reports, ["rejected", "info_requested"]),
  };
}
