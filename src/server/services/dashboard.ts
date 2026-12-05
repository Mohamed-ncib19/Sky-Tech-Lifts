import { prisma } from "@/server/db";
import { can, type AccessContext } from "@/server/policy/can";
import { delayedProjectFilter } from "./projects";

const projectRow = {
  id: true,
  reference: true,
  name: true,
  status: true,
  expectedEndDate: true,
  customer: { select: { name: true } },
} as const;

// Figures for the administration dashboard. Every number is counted from the
// database, and a group is null when the caller's permissions do not cover it.
export async function getAdminDashboard(ctx: AccessContext) {
  const seesProjects = can(ctx, "project.view_all");
  const seesEmployees = can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");
  const visible = { archivedAt: null };

  const [projects, elevators, recentProjects, delayedProjects] = seesProjects
    ? await Promise.all([
        Promise.all([
          prisma.project.count({ where: { ...visible, status: { in: ["active", "pending_final_approval"] } } }),
          prisma.project.count({ where: { ...visible, ...delayedProjectFilter() } }),
          prisma.project.count({ where: { ...visible, status: "completed" } }),
        ]).then(([active, delayed, completed]) => ({ active, delayed, completed })),
        Promise.all([
          prisma.elevator.count(),
          prisma.elevator.count({ where: { status: "installation_in_progress" } }),
        ]).then(([total, installing]) => ({ total, installing })),
        prisma.project.findMany({
          where: visible,
          orderBy: [{ createdAt: "desc" }, { reference: "desc" }],
          take: 5,
          select: projectRow,
        }),
        prisma.project.findMany({
          where: { ...visible, ...delayedProjectFilter() },
          orderBy: { expectedEndDate: "asc" },
          take: 5,
          select: projectRow,
        }),
      ])
    : [null, null, null, null];

  const employees = seesEmployees
    ? await prisma.user
        .groupBy({ by: ["status"], where: { userType: "internal" }, _count: true })
        .then((rows) => {
          const count = (status: string) => rows.find((r) => r.status === status)?._count ?? 0;
          return { active: count("active"), invited: count("invited"), deactivated: count("deactivated") };
        })
    : null;

  return { projects, elevators, recentProjects, delayedProjects, employees };
}
