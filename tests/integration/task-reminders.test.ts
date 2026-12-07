import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assignToProject, createProject } from "@/modules/projects";
import { completeTask, createTask, sendTaskDeadlineNotices, startTask } from "@/modules/tasks";
import { prisma } from "@/server/db";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The daily job (P2-016): the person holding a task is told when its deadline
// is near (NTF-03); the administration is told when a task is late (NTF-02).
// Running it again creates nothing.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const TODAY = new Date("2026-12-10");
const day = (offset: number) => new Date(TODAY.getTime() + offset * 86_400_000);
const noticesOf = async (userId: string) =>
  (await prisma.notification.findMany({ where: { recipientId: userId, type: { in: ["task.deadline_approaching", "task.overdue"] } }, orderBy: { title: "asc" } })).map(
    (row) => ({ type: row.type, title: row.title, linkPath: row.linkPath }),
  );

async function world() {
  const admin = await actor("admin");
  const manager = await actor("project_manager");
  const chief = await actor("project_chief");
  const project = await createProject(admin.ctx, { name: "Tower lifts", newCustomer: { name: "Tower Offices" }, newBuilding: { name: "Tower" } });
  await assignToProject(admin.ctx, { projectId: project.id, userId: manager.user.id, role: "manager" });
  const task = (title: string, dueDate?: Date, assigned = true) =>
    createTask(admin.ctx, { projectId: project.id, title, dueDate, assigneeId: assigned ? chief.user.id : undefined });
  return { admin, manager, chief, project, task };
}

describe("the daily deadline notices", () => {
  it("tells the person holding a task that it is due tomorrow or today", async () => {
    const { chief, admin, task } = await world();
    const tomorrow = await task("Fit the doors", day(1));
    const today = await task("Check the cabin", day(0));
    await task("Paint the shaft", day(2));
    await task("No deadline");

    const result = await sendTaskDeadlineNotices(TODAY);

    expect(await noticesOf(chief.user.id)).toEqual([
      { type: "task.deadline_approaching", title: "Task due today: Check the cabin", linkPath: `/field/tasks/${today.id}` },
      { type: "task.deadline_approaching", title: "Task due tomorrow: Fit the doors", linkPath: `/field/tasks/${tomorrow.id}` },
    ]);
    expect(await noticesOf(admin.user.id)).toEqual([]);
    expect(result).toEqual({ approaching: 2, overdue: 0 });
  });

  it("tells the administration and the project's manager that a task is late, not the person holding it", async () => {
    const { admin, manager, chief, task } = await world();
    const late = await task("Late rails", day(-1));

    const result = await sendTaskDeadlineNotices(TODAY);

    const notice = { type: "task.overdue", title: "Task overdue: Late rails", linkPath: `/admin/tasks/${late.id}` };
    expect(await noticesOf(admin.user.id)).toEqual([notice]);
    expect(await noticesOf(manager.user.id)).toEqual([notice]);
    expect(await noticesOf(chief.user.id)).toEqual([]);
    expect(result.overdue).toBe(2);
  });

  it("creates nothing when it runs again, the same day or the next", async () => {
    const { admin, chief, task } = await world();
    await task("Late rails", day(-1));
    await task("Check the cabin", day(0));
    await sendTaskDeadlineNotices(TODAY);
    const before = await prisma.notification.count();

    expect(await sendTaskDeadlineNotices(TODAY)).toEqual({ approaching: 0, overdue: 0 });
    // The next day the task of today is late: the administration is told once; nothing is repeated.
    expect(await sendTaskDeadlineNotices(day(1))).toEqual({ approaching: 0, overdue: 2 });
    expect(await sendTaskDeadlineNotices(day(1))).toEqual({ approaching: 0, overdue: 0 });

    expect(await prisma.notification.count()).toBe(before + 2);
    expect((await noticesOf(admin.user.id)).map((notice) => notice.title)).toEqual(["Task overdue: Check the cabin", "Task overdue: Late rails"]);
    expect(await noticesOf(chief.user.id)).toHaveLength(1);
  });

  it("says nothing about completed tasks and tells nobody about a near deadline nobody holds", async () => {
    const { admin, chief, task } = await world();
    const done = await createTask(admin.ctx, { projectId: (await prisma.project.findFirstOrThrow()).id, title: "Done wiring", dueDate: day(-3), assigneeId: chief.user.id, requiresApproval: false });
    await startTask(chief.ctx, { taskId: done.id });
    await completeTask(chief.ctx, { taskId: done.id });
    await task("Nobody holds this", day(1), false);

    expect(await sendTaskDeadlineNotices(TODAY)).toEqual({ approaching: 0, overdue: 0 });
    expect(await prisma.notification.count({ where: { type: { in: ["task.deadline_approaching", "task.overdue"] } } })).toBe(0);
  });
});
