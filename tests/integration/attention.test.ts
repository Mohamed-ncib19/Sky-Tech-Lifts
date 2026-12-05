import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listEvidenceCategories, submitCompletion } from "@/modules/completions";
import { getAttention } from "@/modules/dashboard";
import { assignToProject, createProject, listProjects } from "@/modules/projects";
import { blockTask, completeTask, createTask, startTask, summarizeTasksByProject } from "@/modules/tasks";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

async function company() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const make = (name: string, end: number) =>
    createProject(admin.ctx, { name, newCustomer: { name }, newBuilding: { name }, startDate: day(-90), expectedEndDate: day(end) });

  // Late project with its chief and three kinds of task trouble.
  const hotel = await make("Hotel lifts", -5);
  await assignToProject(admin.ctx, { projectId: hotel.id, userId: chief.user.id, role: "chief" });
  const toReview = await createTask(admin.ctx, { projectId: hotel.id, title: "Wire the cabin", assigneeId: chief.user.id });
  await startTask(chief.ctx, { taskId: toReview.id });
  await completeTask(chief.ctx, { taskId: toReview.id });
  const blocked = await createTask(admin.ctx, { projectId: hotel.id, title: "Fit the doors", assigneeId: chief.user.id });
  await startTask(chief.ctx, { taskId: blocked.id });
  await blockTask(chief.ctx, { taskId: blocked.id, reason: "Wrong frames delivered." });
  await createTask(admin.ctx, { projectId: hotel.id, title: "Order new frames" });

  // On time, nobody leads it.
  const mall = await make("Mall escalators", 60);

  // Waiting for final approval.
  const offices = await make("Office lifts", 30);
  await assignToProject(admin.ctx, { projectId: offices.id, userId: chief.user.id, role: "chief" });
  const finished = (await listEvidenceCategories(admin.ctx)).find((category) => category.key === "finished_installation")!;
  await submitCompletion(chief.ctx, {
    projectId: offices.id,
    completionDate: day(-1),
    description: "Done.",
    technicalObservations: "None.",
    workConfirmed: true,
    photos: [{ categoryId: finished.id, name: "lobby.png", bytes: PNG }],
  });
  return { admin, chief, hotel, mall, offices, toReview, blocked };
}

describe("what needs an administrator", () => {
  it("lists decisions first, then stuck work, then missing people, then late projects, each with where to go", async () => {
    const { admin, hotel, mall, offices, toReview, blocked } = await company();

    const items = await getAttention(admin.ctx);

    expect(items.map((item) => [item.kind, item.title])).toEqual([
      ["completion_review", "Review final completion: Office lifts"],
      ["task_review", "Approve task: Wire the cabin"],
      ["task_blocked", "Blocked: Fit the doors"],
      ["task_unassigned", "Assign task: Order new frames"],
      ["project_without_chief", "Assign a chief: Mall escalators"],
      ["project_late", "Late: Hotel lifts"],
    ]);
    expect(items.map((item) => item.href)).toEqual([
      `/admin/projects/${offices.id}/completion`,
      `/admin/tasks/${toReview.id}`,
      `/admin/tasks/${blocked.id}`,
      expect.stringMatching(/^\/admin\/tasks\//),
      `/admin/projects/${mall.id}?tab=team`,
      `/admin/projects/${hotel.id}`,
    ]);
    expect(items[2].detail).toContain("Wrong frames delivered.");
    expect(items[5].detail).toMatch(/^5 days late/);
  });

  it("is empty for someone who decides nothing", async () => {
    const { chief } = await company();
    expect(await getAttention(chief.ctx)).toEqual([]);
  });

  it("does not ask a person to approve a task assigned to them", async () => {
    const admin = await actor("admin");
    const other = await actor("admin");
    const project = await createProject(admin.ctx, {
      name: "Tower",
      newCustomer: { name: "T" },
      newBuilding: { name: "T" },
      expectedEndDate: day(30),
    });
    await assignToProject(admin.ctx, { projectId: project.id, userId: other.user.id, role: "chief" });
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Inspect", assigneeId: admin.user.id });
    await startTask(admin.ctx, { taskId: task.id });
    await completeTask(admin.ctx, { taskId: task.id });

    expect((await getAttention(admin.ctx)).map((item) => item.kind)).toEqual([]);
    expect((await getAttention(other.ctx)).map((item) => item.kind)).toEqual(["task_review"]);
  });
});

describe("figures for the project list", () => {
  it("names the chief of each project and counts its tasks", async () => {
    const { admin, hotel, mall } = await company();

    const projects = await listProjects(admin.ctx);
    expect(projects.find((project) => project.id === hotel.id)?.chiefName).toMatch(/^Test User/);
    expect(projects.find((project) => project.id === mall.id)?.chiefName).toBeNull();

    const summary = await summarizeTasksByProject(admin.ctx);
    expect(summary[hotel.id]).toEqual({ total: 3, completed: 0, open: 3 });
    expect(summary[mall.id]).toBeUndefined();
  });

  it("counts only the tasks the caller may see", async () => {
    const { chief, hotel } = await company();
    const outsider = await actor("project_chief");
    expect((await summarizeTasksByProject(chief.ctx))[hotel.id]?.total).toBe(3);
    expect(await summarizeTasksByProject(outsider.ctx)).toEqual({});
  });
});
