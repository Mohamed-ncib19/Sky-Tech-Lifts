import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { managesAccounts } from "@/server/policy/accounts";
import type { AccessContext } from "@/server/policy/can";

// The tasks a person holds (CHF-09): how many, how they stand, and how often
// their work was approved or sent back. The approvals and rejections counted
// are those of the tasks the person holds today (A-59).
export async function summarizeTasksOf(ctx: AccessContext, userId: string) {
  if (!managesAccounts(ctx)) throw new ForbiddenError();
  const today = new Date(new Date().toISOString().slice(0, 10));
  const [byStatus, overdue, reviews] = await Promise.all([
    prisma.task.groupBy({ by: ["status"], where: { assigneeId: userId }, _count: { _all: true } }),
    prisma.task.count({ where: { assigneeId: userId, status: { not: "completed" }, dueDate: { lt: today } } }),
    prisma.taskStatusHistory.groupBy({
      by: ["action"],
      where: { action: { in: ["approved", "rejected"] }, task: { assigneeId: userId } },
      _count: { _all: true },
    }),
  ]);
  const total = byStatus.reduce((sum, row) => sum + row._count._all, 0);
  const completed = byStatus.find((row) => row.status === "completed")?._count._all ?? 0;
  const reviewed = (action: string) => reviews.find((row) => row.action === action)?._count._all ?? 0;
  return { total, completed, open: total - completed, overdue, approved: reviewed("approved"), rejected: reviewed("rejected") };
}

// Tasks by title or reference, among those the caller may see (header search).
export async function searchTasks(ctx: AccessContext, q: string, most: number) {
  const { likeText } = await import("@/server/search");
  const { projectScope } = await import("@/modules/projects");
  const contains = { contains: likeText(q), mode: "insensitive" as const };
  const rows = await prisma.task.findMany({
    where: { AND: [{ OR: [{ project: projectScope(ctx) }, { assigneeId: ctx.userId }] }, { OR: [{ title: contains }, { reference: contains }] }] },
    orderBy: { createdAt: "desc" },
    take: most,
    select: { id: true, title: true, reference: true, project: { select: { name: true } } },
  });
  return rows.map((row) => ({ id: row.id, name: row.title, detail: `${row.reference}, ${row.project.name}` }));
}
