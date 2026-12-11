import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";

// The projects and elevators of one calendar year, for the annual report.
// Needs "project.view_all": the report is about the whole company.

// An elevator counts as sold in the year its project was created (the
// project is what the customer ordered). Elevators added to the fleet
// without a project (maintenance-only customers) are not sales.
export async function getProjectYear(ctx: AccessContext, year: number) {
  if (ctx.userType !== "internal" || !can(ctx, "project.view_all")) throw new ForbiddenError();
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [byType, byMaker, projects, completed, values, fleet, byMonth] = await Promise.all([
    prisma.$queryRaw<{ type: string | null; count: number; customers: number }[]>`
      SELECT nullif(btrim(e."elevator_type"), '') AS "type", count(*)::int AS "count", count(DISTINCT p."customer_id")::int AS "customers"
      FROM "elevators" e JOIN "projects" p ON p."id" = e."project_id"
      WHERE p."created_at" >= ${from} AND p."created_at" < ${to}
      GROUP BY 1 ORDER BY 2 DESC, 1`,
    prisma.$queryRaw<{ maker: string | null; model: string | null; count: number }[]>`
      SELECT nullif(btrim(e."manufacturer"), '') AS "maker", nullif(btrim(e."model"), '') AS "model", count(*)::int AS "count"
      FROM "elevators" e JOIN "projects" p ON p."id" = e."project_id"
      WHERE p."created_at" >= ${from} AND p."created_at" < ${to}
      GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10`,
    prisma.project.count({ where: { createdAt: { gte: from, lt: to } } }),
    prisma.project.count({ where: { completedAt: { gte: from, lt: to } } }),
    prisma.project.aggregate({ where: { createdAt: { gte: from, lt: to } }, _sum: { contractValue: true } }),
    prisma.elevator.groupBy({ by: ["status"], _count: { _all: true } }),
    // Projects started and finished in each month of the year.
    prisma.$queryRaw<{ month: number; started: number; completed: number }[]>`
      SELECT m."month",
             (SELECT count(*) FROM "projects" p WHERE p."created_at" >= ${from} AND p."created_at" < ${to}
                AND extract(month FROM p."created_at")::int = m."month")::int AS "started",
             (SELECT count(*) FROM "projects" p WHERE p."completed_at" >= ${from} AND p."completed_at" < ${to}
                AND extract(month FROM p."completed_at")::int = m."month")::int AS "completed"
      FROM generate_series(1, 12) AS m("month")`,
  ]);
  return {
    projectsStarted: projects,
    projectsCompleted: completed,
    contractValue: values._sum.contractValue?.toFixed(3) ?? "0.000",
    elevatorsSold: byType.reduce((sum, row) => sum + row.count, 0),
    byType,
    byMaker,
    fleetByStatus: fleet.map((row) => ({ status: row.status, count: row._count._all })),
    byMonth: [...byMonth].sort((a, b) => a.month - b.month),
  };
}
