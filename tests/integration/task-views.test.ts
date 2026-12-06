import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createProject } from "@/modules/projects";
import { blockTask, completeTask, createTask, getTaskStatistics, listTaskFilterOptions, listTasks, startTask } from "@/modules/tasks";
import { prisma } from "@/server/db";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The administrator's views of every task (TSK-11, TSK-12) and the completion
// figures per project and per person (TSK-13): P2-015.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => {
  const date = new Date(new Date().toISOString().slice(0, 10));
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
};
const nameOf = async (userId: string) => (await prisma.employeeProfile.findUniqueOrThrow({ where: { userId } })).fullName;
const titles = (tasks: { title: string }[]) => tasks.map((task) => task.title);

// Two projects, two chiefs, six tasks: one late, two due soon, one far away,
// one blocked, one completed.
async function world() {
  const admin = await actor("admin");
  const sami = await actor("project_chief");
  const lina = await actor("project_chief");
  const project = (name: string) => createProject(admin.ctx, { name, newCustomer: { name: `${name} customer` }, newBuilding: { name: "Tower" } });
  const royal = await project("Royal lifts");
  const lac = await project("Lac lift");

  await createTask(admin.ctx, { projectId: royal.id, title: "Late rails", dueDate: day(-2), assigneeId: sami.user.id });
  const soon = await createTask(admin.ctx, { projectId: royal.id, title: "Soon doors", dueDate: day(3), assigneeId: sami.user.id });
  await startTask(sami.ctx, { taskId: soon.id });
  await createTask(admin.ctx, { projectId: royal.id, title: "Far cabin", dueDate: day(30), assigneeId: lina.user.id });
  const done = await createTask(admin.ctx, { projectId: royal.id, title: "Done wiring", dueDate: day(-5), assigneeId: sami.user.id, requiresApproval: false });
  await startTask(sami.ctx, { taskId: done.id });
  await completeTask(sami.ctx, { taskId: done.id });
  const blocked = await createTask(admin.ctx, { projectId: lac.id, title: "Blocked motor", assigneeId: lina.user.id });
  await startTask(lina.ctx, { taskId: blocked.id });
  await blockTask(lina.ctx, { taskId: blocked.id, reason: "The motor has not arrived." });
  await createTask(admin.ctx, { projectId: lac.id, title: "Today panel", dueDate: day(0) });
  return { admin, sami, lina, royal, lac };
}

describe("the views of every task", () => {
  it("shows the late tasks: past their day and not completed", async () => {
    const { admin } = await world();
    const late = await listTasks(admin.ctx, { view: "overdue" });
    expect(titles(late)).toEqual(["Late rails"]);
    expect(late[0].overdue).toBe(true);
  });

  it("shows what is due from today to seven days ahead, earliest first", async () => {
    const { admin } = await world();
    expect(titles(await listTasks(admin.ctx, { view: "upcoming" }))).toEqual(["Today panel", "Soon doors"]);
  });

  it("shows the blocked, the completed and the open tasks", async () => {
    const { admin } = await world();
    expect(titles(await listTasks(admin.ctx, { view: "blocked" }))).toEqual(["Blocked motor"]);
    expect(titles(await listTasks(admin.ctx, { view: "completed" }))).toEqual(["Done wiring"]);
    expect(titles(await listTasks(admin.ctx, { view: "pending_approval" }))).toEqual([]);
    expect(titles(await listTasks(admin.ctx, { view: "open" })).sort()).toEqual(["Blocked motor", "Far cabin", "Late rails", "Soon doors", "Today panel"]);
    expect(await listTasks(admin.ctx)).toHaveLength(6);
  });

  it("is narrowed by project and by the person holding the task, alone or with a view", async () => {
    const { admin, sami, lina, lac } = await world();
    expect(titles(await listTasks(admin.ctx, { projectId: lac.id })).sort()).toEqual(["Blocked motor", "Today panel"]);
    expect(titles(await listTasks(admin.ctx, { assigneeId: sami.user.id })).sort()).toEqual(["Done wiring", "Late rails", "Soon doors"]);
    expect(titles(await listTasks(admin.ctx, { view: "overdue", assigneeId: sami.user.id }))).toEqual(["Late rails"]);
    expect(await listTasks(admin.ctx, { view: "overdue", assigneeId: lina.user.id })).toEqual([]);
  });

  it("refuses a view or a value that does not exist", async () => {
    const { admin } = await world();
    await expect(listTasks(admin.ctx, { view: "lost" as never })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(listTasks(admin.ctx, { projectId: "x" })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("shows a chief only their own tasks, whatever is asked", async () => {
    const { sami, lina, lac } = await world();
    expect(titles(await listTasks(sami.ctx)).sort()).toEqual(["Done wiring", "Late rails", "Soon doors"]);
    expect(await listTasks(sami.ctx, { projectId: lac.id })).toEqual([]);
    expect(await listTasks(sami.ctx, { assigneeId: lina.user.id })).toEqual([]);
  });

  it("offers the projects and the people that have a task the viewer may see", async () => {
    const { admin, sami, lina } = await world();
    const options = await listTaskFilterOptions(admin.ctx);
    expect(options.projects.map((project) => project.name)).toEqual(["Lac lift", "Royal lifts"]);
    expect(options.people.map((person) => person.name)).toEqual([await nameOf(lina.user.id), await nameOf(sami.user.id)].sort());

    const own = await listTaskFilterOptions(sami.ctx);
    expect(own.projects.map((project) => project.name)).toEqual(["Royal lifts"]);
    expect(own.people).toEqual([{ id: sami.user.id, name: await nameOf(sami.user.id) }]);
  });
});

describe("the task figures", () => {
  it("counts per project: all, completed, open, late", async () => {
    const { admin, royal, lac } = await world();
    const { byProject } = await getTaskStatistics(admin.ctx);
    expect(byProject).toEqual([
      { id: lac.id, name: "Lac lift", total: 2, completed: 0, open: 2, overdue: 0 },
      { id: royal.id, name: "Royal lifts", total: 4, completed: 1, open: 3, overdue: 1 },
    ]);
  });

  it("counts per person, with the tasks nobody holds on a last line", async () => {
    const { admin, sami, lina } = await world();
    const { byPerson } = await getTaskStatistics(admin.ctx);
    const people = [
      { id: lina.user.id, name: await nameOf(lina.user.id), total: 2, completed: 0, open: 2, overdue: 0 },
      { id: sami.user.id, name: await nameOf(sami.user.id), total: 3, completed: 1, open: 2, overdue: 1 },
    ].sort((a, b) => a.name.localeCompare(b.name));
    expect(byPerson).toEqual([...people, { id: null, name: null, total: 1, completed: 0, open: 1, overdue: 0 }]);
  });

  it("counts only what the viewer may see", async () => {
    const { sami, royal } = await world();
    const figures = await getTaskStatistics(sami.ctx);
    expect(figures.byProject).toEqual([{ id: royal.id, name: "Royal lifts", total: 3, completed: 1, open: 2, overdue: 1 }]);
    expect(figures.byPerson).toHaveLength(1);
  });
});
