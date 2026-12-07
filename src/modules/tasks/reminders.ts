import { listActiveUserIdsWithPermission } from "@/modules/identity";
import { notifyMany, type NotificationMessage } from "@/modules/notifications";
import { prisma } from "@/server/db";

// The daily deadline notices (P2-016). The person holding a task is told once
// when it is due tomorrow or today (NTF-03); the people who manage tasks and
// the project's managers are told once when it is late (NTF-02). "Once" is per
// task and deadline: the uniqueness key of each notice names both, so running
// the job again, the same day or later, creates nothing (A-58).

const DAY = 86_400_000;
const LOCK = 7_216_001;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const startOfToday = () => new Date(isoDay(new Date()));

type Notice = NotificationMessage & { recipientIds: string[] };

// Returns how many notices were created. Safe to run from several copies of
// the application at once: one of them does the work, the others skip.
export async function sendTaskDeadlineNotices(today: Date = startOfToday()): Promise<{ approaching: number; overdue: number }> {
  const tomorrow = new Date(today.getTime() + DAY);
  return prisma.$transaction(async (tx) => {
    const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK}) AS locked`;
    if (!locked) return { approaching: 0, overdue: 0 };

    const [tasks, managers] = await Promise.all([
      tx.task.findMany({
        where: { status: { not: "completed" }, dueDate: { lte: tomorrow } },
        select: {
          id: true,
          reference: true,
          title: true,
          dueDate: true,
          assignee: { select: { id: true, status: true } },
          project: {
            select: {
              name: true,
              assignments: { where: { assignmentRole: "manager", endedAt: null, user: { status: "active" } }, select: { userId: true } },
            },
          },
        },
      }),
      listActiveUserIdsWithPermission(tx, "task.manage"),
    ]);

    const approaching: Notice[] = [];
    const overdue: Notice[] = [];
    for (const task of tasks) {
      const due = isoDay(task.dueDate!);
      const body = `${task.reference}, project ${task.project.name}.`;
      if (task.dueDate! < today) {
        overdue.push({
          recipientIds: [...new Set([...managers, ...task.project.assignments.map((assignment) => assignment.userId)])],
          type: "task.overdue",
          title: `Task overdue: ${task.title}`,
          body,
          linkPath: `/admin/tasks/${task.id}`,
          entityType: "task",
          entityId: task.id,
          dedupeKey: `task.overdue:${task.id}:${due}`,
        });
      } else if (task.assignee?.status === "active") {
        approaching.push({
          recipientIds: [task.assignee.id],
          type: "task.deadline_approaching",
          title: `Task due ${due === isoDay(today) ? "today" : "tomorrow"}: ${task.title}`,
          body,
          linkPath: `/field/tasks/${task.id}`,
          entityType: "task",
          entityId: task.id,
          dedupeKey: `task.deadline_approaching:${task.id}:${due}`,
        });
      }
    }
    return { approaching: await notifyMany(tx, approaching), overdue: await notifyMany(tx, overdue) };
  });
}
