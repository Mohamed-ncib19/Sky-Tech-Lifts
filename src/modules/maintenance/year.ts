import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";

// The maintenance of one calendar year, for the annual report: the requests
// by kind and month, and the elevators that had faults, worst first. A fault
// is any request that is not planned upkeep (preventive maintenance or an
// inspection) and that was not rejected.

const PLANNED = ["preventive_maintenance", "inspection"];

export async function getMaintenanceYear(ctx: AccessContext, year: number) {
  const seesAll = ctx.userType === "internal" && (can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all"));
  if (!seesAll) throw new ForbiddenError();
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [byCategory, byMonth, faulty, visits] = await Promise.all([
    prisma.maintenanceRequest.groupBy({
      by: ["category"],
      where: { createdAt: { gte: from, lt: to }, status: { not: "rejected" } },
      _count: { _all: true },
    }),
    prisma.$queryRaw<{ month: number; faults: number; planned: number }[]>`
      SELECT extract(month FROM "created_at")::int AS "month",
             count(*) FILTER (WHERE "category" <> ALL(${PLANNED}))::int AS "faults",
             count(*) FILTER (WHERE "category" = ANY(${PLANNED}))::int AS "planned"
      FROM "maintenance_requests"
      WHERE "created_at" >= ${from} AND "created_at" < ${to} AND "status" <> 'rejected'
      GROUP BY 1`,
    prisma.maintenanceRequest.groupBy({
      by: ["elevatorId"],
      where: { createdAt: { gte: from, lt: to }, status: { not: "rejected" }, category: { notIn: PLANNED } },
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy: [{ _count: { elevatorId: "desc" } }],
      take: 25,
    }),
    prisma.maintenanceIntervention.count({ where: { status: "completed", endedAt: { gte: from, lt: to } } }),
  ]);
  const elevatorIds = faulty.map((row) => row.elevatorId);
  const [details, categories] = await Promise.all([
    prisma.maintenanceRequest.findMany({
      where: { elevatorId: { in: elevatorIds } },
      distinct: ["elevatorId"],
      select: {
        elevatorId: true,
        elevator: { select: { reference: true, elevatorType: true, manufacturer: true } },
        building: { select: { name: true, city: true } },
        customer: { select: { name: true } },
      },
    }),
    prisma.maintenanceRequest.groupBy({
      by: ["elevatorId", "category"],
      where: { elevatorId: { in: elevatorIds }, createdAt: { gte: from, lt: to }, status: { not: "rejected" }, category: { notIn: PLANNED } },
      _count: { _all: true },
    }),
  ]);
  const detailOf = new Map(details.map((row) => [row.elevatorId, row]));
  const months = new Map(byMonth.map((row) => [row.month, row]));
  return {
    requests: byCategory.reduce((sum, row) => sum + row._count._all, 0),
    faults: byCategory.filter((row) => !PLANNED.includes(row.category)).reduce((sum, row) => sum + row._count._all, 0),
    visitsCompleted: visits,
    byCategory: byCategory.map((row) => ({ category: row.category, count: row._count._all })).sort((a, b) => b.count - a.count),
    byMonth: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, faults: months.get(i + 1)?.faults ?? 0, planned: months.get(i + 1)?.planned ?? 0 })),
    faultyElevators: faulty.map((row) => {
      const detail = detailOf.get(row.elevatorId);
      return {
        elevatorId: row.elevatorId,
        reference: detail?.elevator.reference ?? "-",
        type: detail?.elevator.elevatorType ?? null,
        manufacturer: detail?.elevator.manufacturer ?? null,
        building: detail ? [detail.building.name, detail.building.city].filter(Boolean).join(", ") : "-",
        customer: detail?.customer.name ?? "-",
        faults: row._count._all,
        last: row._max.createdAt,
        categories: categories
          .filter((entry) => entry.elevatorId === row.elevatorId)
          .sort((a, b) => b._count._all - a._count._all)
          .map((entry) => ({ category: entry.category, count: entry._count._all })),
      };
    }),
  };
}
