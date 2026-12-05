import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openFile } from "@/modules/files";
import { listNotifications } from "@/modules/notifications";
import { addElevator, assignToProject, createProject } from "@/modules/projects";
import {
  approveTask,
  assignTask,
  blockTask,
  completeTask,
  createTask,
  getTask,
  listMyTasks,
  listProjectTasks,
  rejectTask,
  reportTaskProgress,
  resumeTask,
  startTask,
  unblockTask,
} from "@/modules/tasks";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { actor } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);

async function setup() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const project = await createProject(admin.ctx, {
    name: "Tower lifts",
    newCustomer: { name: "Tower Offices" },
    newBuilding: { name: "Tower" },
  });
  return { admin, chief, project };
}

// A task assigned to the chief and already started.
async function startedTask(requiresApproval = true) {
  const world = await setup();
  const task = await createTask(world.admin.ctx, {
    projectId: world.project.id,
    title: "Install guide rails",
    assigneeId: world.chief.user.id,
    requiresApproval,
  });
  await startTask(world.chief.ctx, { taskId: task.id });
  return { ...world, task };
}

const actions = async (taskId: string) =>
  (await prisma.taskStatusHistory.findMany({ where: { taskId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })).map(
    (row) => row.action,
  );

// Scenario B (docs/TESTING_STRATEGY.md) and the rules of docs/ARCHITECTURE.md §5.3.
describe("creating and assigning tasks", () => {
  it("creates a task with a reference, status To Do and a history entry", async () => {
    const { admin, project } = await setup();

    const task = await createTask(admin.ctx, { projectId: project.id, title: "Install guide rails" });

    expect(task.reference).toMatch(/^TSK-\d{4}-0001$/);
    const detail = await getTask(admin.ctx, task.id);
    expect(detail).toMatchObject({ status: "todo", completionPct: 0, assignee: null, requiresApproval: true });
    expect(detail.history).toEqual([
      expect.objectContaining({ action: "created", toStatus: "todo", actorName: expect.stringMatching(/^Test User/) }),
    ]);
    expect(detail.history[0].at).toBeInstanceOf(Date);
  });

  it("can be marked as required before the project is finished", async () => {
    const { admin, project } = await setup();
    const plain = await createTask(admin.ctx, { projectId: project.id, title: "Tidy the site" });
    const required = await createTask(admin.ctx, {
      projectId: project.id,
      title: "Final safety inspection",
      requiredForCompletion: true,
    });

    expect((await getTask(admin.ctx, plain.id)).requiredForCompletion).toBe(false);
    expect((await getTask(admin.ctx, required.id)).requiredForCompletion).toBe(true);
    expect((await listProjectTasks(admin.ctx, project.id)).map((task) => [task.title, task.requiredForCompletion])).toEqual(
      expect.arrayContaining([
        ["Tidy the site", false],
        ["Final safety inspection", true],
      ]),
    );
  });

  it("assigns it: status Assigned, the chief gets an unread notification linking to the task", async () => {
    const { admin, chief, project } = await setup();
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Install guide rails" });

    await assignTask(admin.ctx, { taskId: task.id, assigneeId: chief.user.id });

    expect(await getTask(admin.ctx, task.id)).toMatchObject({
      status: "assigned",
      assignee: { id: chief.user.id },
    });
    expect((await listNotifications(chief.ctx))[0]).toMatchObject({
      type: "task.assigned",
      linkPath: `/field/tasks/${task.id}`,
      readAt: null,
    });
    expect(await actions(task.id)).toEqual(["created", "assigned"]);
  });

  it("creates a task already assigned when an assignee is given", async () => {
    const { admin, chief, project } = await setup();
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Wire the cabin", assigneeId: chief.user.id });

    expect((await getTask(chief.ctx, task.id)).status).toBe("assigned");
    expect(await actions(task.id)).toEqual(["created", "assigned"]);
    expect(await listNotifications(chief.ctx)).toHaveLength(1);
  });

  it("reassigns: recorded from one person to the other, and the first loses the task", async () => {
    const { admin, chief, project } = await setup();
    const second = await actor("project_chief");
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Wire the cabin", assigneeId: chief.user.id });

    await assignTask(admin.ctx, { taskId: task.id, assigneeId: second.user.id });

    const last = await prisma.taskStatusHistory.findFirstOrThrow({ where: { taskId: task.id, action: "reassigned" } });
    expect(last).toMatchObject({ fromAssigneeId: chief.user.id, toAssigneeId: second.user.id, actorId: admin.user.id });
    await expect(getTask(chief.ctx, task.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await getTask(second.ctx, task.id)).status).toBe("assigned");
  });

  it("links a task to an elevator of the same project only", async () => {
    const { admin, project } = await setup();
    const elevator = await addElevator(admin.ctx, { projectId: project.id });
    const other = await createProject(admin.ctx, { name: "Other", newCustomer: { name: "Other" }, newBuilding: { name: "B" } });
    const foreign = await addElevator(admin.ctx, { projectId: other.id });

    const task = await createTask(admin.ctx, { projectId: project.id, title: "Test doors", elevatorId: elevator.id });
    expect((await getTask(admin.ctx, task.id)).elevator).toMatchObject({ id: elevator.id });
    await expect(
      createTask(admin.ctx, { projectId: project.id, title: "Wrong lift", elevatorId: foreign.id }),
    ).rejects.toMatchObject({ code: "elevator_not_of_project" });
  });

  it("requires a title and an assignable person", async () => {
    const { admin, project } = await setup();
    const client = await actor("client");
    await expect(createTask(admin.ctx, { projectId: project.id, title: "  " })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      createTask(admin.ctx, { projectId: project.id, title: "For a client", assigneeId: client.user.id }),
    ).rejects.toMatchObject({ code: "user_not_assignable" });
  });

  it("does not let a chief create or assign tasks", async () => {
    const { admin, chief, project } = await setup();
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Wire the cabin" });

    await expect(createTask(chief.ctx, { projectId: project.id, title: "Mine" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(assignTask(chief.ctx, { taskId: task.id, assigneeId: chief.user.id })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lets a project manager manage tasks on a project they manage, and no other", async () => {
    const { admin, chief, project } = await setup();
    const manager = await actor("project_manager");
    const other = await createProject(admin.ctx, { name: "Other", newCustomer: { name: "Other" }, newBuilding: { name: "B" } });
    await assignToProject(admin.ctx, { projectId: project.id, userId: manager.user.id, role: "manager" });

    const task = await createTask(manager.ctx, { projectId: project.id, title: "Managed", assigneeId: chief.user.id });
    expect(task.reference).toMatch(/^TSK-/);
    await expect(createTask(manager.ctx, { projectId: other.id, title: "Elsewhere" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("working on a task", () => {
  it("starts, then saves percentage, note and photo", async () => {
    const { admin, chief, task } = await startedTask();

    await reportTaskProgress(chief.ctx, {
      taskId: task.id,
      percentage: 40,
      note: "Rails fixed on floors 1 to 4",
      photos: [{ name: "rails.png", bytes: PNG }],
    });

    const detail = await getTask(admin.ctx, task.id);
    expect(detail).toMatchObject({ status: "in_progress", completionPct: 40 });
    expect(detail.updates).toEqual([
      expect.objectContaining({
        kind: "progress_note",
        body: "Rails fixed on floors 1 to 4",
        authorName: expect.stringMatching(/^Test User/),
        photos: [expect.objectContaining({ name: "rails.png" })],
      }),
    ]);
    // The photo opens for people who see the task, and for nobody else.
    const fileId = detail.updates[0].photos[0].fileId;
    expect((await openFile(admin.ctx, fileId)).bytes.equals(PNG)).toBe(true);
    const outsider = await actor("project_chief");
    await expect(openFile(outsider.ctx, fileId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses 100 % as progress and progress with nothing in it", async () => {
    const { chief, task } = await startedTask();
    await expect(reportTaskProgress(chief.ctx, { taskId: task.id, percentage: 100 })).rejects.toMatchObject({
      code: "invalid_percentage",
    });
    await expect(reportTaskProgress(chief.ctx, { taskId: task.id })).rejects.toMatchObject({ code: "progress_required" });
  });

  it("blocks only with a reason, and unblocks", async () => {
    const { chief, task } = await startedTask();
    await expect(blockTask(chief.ctx, { taskId: task.id, reason: " " })).rejects.toMatchObject({ code: "reason_required" });

    await blockTask(chief.ctx, { taskId: task.id, reason: "Guide rails not delivered" });
    const blocked = await getTask(chief.ctx, task.id);
    expect(blocked.status).toBe("blocked");
    expect(blocked.history.at(-1)).toMatchObject({ action: "blocked", note: "Guide rails not delivered" });

    await unblockTask(chief.ctx, { taskId: task.id });
    expect((await getTask(chief.ctx, task.id)).status).toBe("in_progress");
  });

  it("submits for approval and tells the administrators", async () => {
    const { admin, chief, task } = await startedTask();

    await completeTask(chief.ctx, { taskId: task.id });

    expect(await getTask(chief.ctx, task.id)).toMatchObject({ status: "pending_approval" });
    expect((await listNotifications(admin.ctx))[0]).toMatchObject({
      type: "task.awaiting_approval",
      linkPath: `/admin/tasks/${task.id}`,
    });
  });

  it("completes directly when the task needs no approval", async () => {
    const { chief, task } = await startedTask(false);
    await completeTask(chief.ctx, { taskId: task.id });
    expect(await getTask(chief.ctx, task.id)).toMatchObject({ status: "completed", completionPct: 100 });
  });

  it("does not let someone else on the project work on the task", async () => {
    const { admin, project, task } = await startedTask();
    const teammate = await actor("technician");
    await assignToProject(admin.ctx, { projectId: project.id, userId: teammate.user.id, role: "technician" });

    // A teammate sees the task of their project but cannot act on it.
    expect((await getTask(teammate.ctx, task.id)).id).toBe(task.id);
    await expect(completeTask(teammate.ctx, { taskId: task.id })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(reportTaskProgress(teammate.ctx, { taskId: task.id, percentage: 10 })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("hides the task from people who are neither on the project nor its assignee", async () => {
    const { task } = await startedTask();
    const outsider = await actor("project_chief");
    await expect(getTask(outsider.ctx, task.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(startTask(outsider.ctx, { taskId: task.id })).rejects.toBeInstanceOf(NotFoundError);
    expect(await listMyTasks(outsider.ctx)).toEqual([]);
  });
});

describe("reviewing a task", () => {
  it("approves: Completed at 100 %, the chief is told, every action is in the history with actor and time", async () => {
    const { admin, chief, project, task } = await startedTask();
    await reportTaskProgress(chief.ctx, { taskId: task.id, percentage: 80 });
    await completeTask(chief.ctx, { taskId: task.id });

    await approveTask(admin.ctx, { taskId: task.id });

    const detail = await getTask(admin.ctx, task.id);
    expect(detail).toMatchObject({ status: "completed", completionPct: 100 });
    expect(detail.history.map((entry) => entry.action)).toEqual([
      "created",
      "assigned",
      "started",
      "progress_updated",
      "submitted",
      "approved",
    ]);
    for (const entry of detail.history) {
      expect(entry.actorName).toMatch(/^Test User/);
      expect(entry.at).toBeInstanceOf(Date);
    }
    expect((await listNotifications(chief.ctx))[0]).toMatchObject({ type: "task.approved" });
    // TSK-09: the completed task stays on the project.
    expect((await listProjectTasks(admin.ctx, project.id)).map((t) => t.id)).toEqual([task.id]);
  });

  it("rejects only with a reason; the chief resumes and resubmits; both rounds stay in the history", async () => {
    const { admin, chief, task } = await startedTask();
    await completeTask(chief.ctx, { taskId: task.id });
    await expect(rejectTask(admin.ctx, { taskId: task.id, reason: "" })).rejects.toMatchObject({ code: "reason_required" });

    await rejectTask(admin.ctx, { taskId: task.id, reason: "Bracket photo missing" });
    expect(await getTask(chief.ctx, task.id)).toMatchObject({ status: "rejected" });
    expect((await listNotifications(chief.ctx))[0]).toMatchObject({ type: "task.rejected" });

    await resumeTask(chief.ctx, { taskId: task.id });
    await completeTask(chief.ctx, { taskId: task.id });
    await approveTask(admin.ctx, { taskId: task.id });

    expect(await actions(task.id)).toEqual([
      "created",
      "assigned",
      "started",
      "submitted",
      "rejected",
      "resumed",
      "submitted",
      "approved",
    ]);
    const rejection = await prisma.taskStatusHistory.findFirstOrThrow({ where: { taskId: task.id, action: "rejected" } });
    expect(rejection.note).toBe("Bracket photo missing");
  });

  it("never lets the assignee approve their own task, even an administrator", async () => {
    const { admin, project } = await setup();
    const task = await createTask(admin.ctx, { projectId: project.id, title: "Own work", assigneeId: admin.user.id });
    await startTask(admin.ctx, { taskId: task.id });
    await completeTask(admin.ctx, { taskId: task.id });

    await expect(approveTask(admin.ctx, { taskId: task.id })).rejects.toMatchObject({ code: "self_review" });
    await expect(rejectTask(admin.ctx, { taskId: task.id, reason: "x" })).rejects.toMatchObject({ code: "self_review" });
    expect((await getTask(admin.ctx, task.id)).status).toBe("pending_approval");
  });

  it("does not let a chief review", async () => {
    const { admin, chief, project, task } = await startedTask();
    const second = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: second.user.id, role: "chief" });
    await completeTask(chief.ctx, { taskId: task.id });
    await expect(approveTask(second.ctx, { taskId: task.id })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("task lists", () => {
  it("marks a task overdue from its due date, without storing it", async () => {
    const { admin, chief, project } = await setup();
    const yesterday = new Date(new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10));
    const tomorrow = new Date(new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10));
    await createTask(admin.ctx, { projectId: project.id, title: "Late", assigneeId: chief.user.id, dueDate: yesterday });
    await createTask(admin.ctx, { projectId: project.id, title: "On time", assigneeId: chief.user.id, dueDate: tomorrow });

    const mine = await listMyTasks(chief.ctx);
    expect(mine.map((t) => [t.title, t.overdue])).toEqual(
      expect.arrayContaining([
        ["Late", true],
        ["On time", false],
      ]),
    );
    expect(mine[0]).toMatchObject({ projectName: "Tower lifts" });
  });

  it("lists the tasks of a project only to people who see the project", async () => {
    const { admin, project } = await setup();
    await createTask(admin.ctx, { projectId: project.id, title: "One" });
    const outsider = await actor("project_chief");
    expect(await listProjectTasks(admin.ctx, project.id)).toHaveLength(1);
    await expect(listProjectTasks(outsider.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("database guards", () => {
  it("refuses a review recorded by the assignee, whatever the application does", async () => {
    const { chief, task } = await startedTask();
    await completeTask(chief.ctx, { taskId: task.id });
    await expect(
      prisma.taskStatusHistory.create({
        data: { taskId: task.id, action: "approved", fromStatus: "pending_approval", toStatus: "completed", actorId: chief.user.id },
      }),
    ).rejects.toThrow(/assigned to/);
  });

  it("keeps the history append-only", async () => {
    const { task } = await startedTask();
    const row = await prisma.taskStatusHistory.findFirstOrThrow({ where: { taskId: task.id } });
    await expect(prisma.taskStatusHistory.update({ where: { id: row.id }, data: { note: "rewritten" } })).rejects.toThrow(
      /append-only/,
    );
    await expect(prisma.taskStatusHistory.delete({ where: { id: row.id } })).rejects.toThrow(/append-only/);
  });

  it("refuses a completed task below 100 % and an assigned status without an assignee", async () => {
    const { task } = await startedTask();
    await expect(prisma.task.update({ where: { id: task.id }, data: { status: "completed", completionPct: 90 } })).rejects.toThrow();
    await expect(prisma.task.update({ where: { id: task.id }, data: { assigneeId: null } })).rejects.toThrow();
  });
});
