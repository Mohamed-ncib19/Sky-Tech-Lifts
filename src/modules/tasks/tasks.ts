import { z } from "zod";
import {
  nextTaskState,
  type TaskAction,
  type TaskActionInput,
  type TaskActor,
  type TaskStatus,
} from "@/domain/task-state";
import type { PermissionKey } from "@/domain/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { registerFileAccessRule, storeFile } from "@/modules/files";
import { findAssignableUser, listActiveUserIdsWithPermission } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import {
  advanceProjectStageIn,
  findProjectElevator,
  findVisibleProject,
  listProjectManagerIds,
  managesProject,
  projectScope,
} from "@/modules/projects";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { ensureStepTaskIn } from "./steps";

// Project tasks (docs/ARCHITECTURE.md §5.3). The rules of the workflow live in
// the pure state machine (src/domain/task-state.ts); this file loads the task,
// asks the state machine, and saves the answer with its history, notification
// and audit entry in one transaction.

export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

const id = (message: string) => z.string().refine(isUuid, message);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const createSchema = z
  .object({
    projectId: id("Unknown project."),
    title: z.string().trim().min(1, "The task title is required.").max(200),
    description: optionalText(4000),
    elevatorId: id("Unknown elevator.").optional(),
    assigneeId: id("Choose a person.").optional(),
    priority: z.enum(TASK_PRIORITIES, { error: "Choose a priority." }).default("normal"),
    startDate: z.date().optional(),
    dueDate: z.date().optional(),
    requiresApproval: z.boolean().default(true),
    // The project cannot be submitted for final completion while this task is open (CMP-06).
    requiredForCompletion: z.boolean().default(false),
  })
  .refine((task) => !task.startDate || !task.dueDate || task.dueDate >= task.startDate, {
    message: "The due date cannot be before the start date.",
  });
export type TaskInput = z.input<typeof createSchema>;

const taskId = z.object({ taskId: id("Unknown task.") });
const assignSchema = taskId.extend({ assigneeId: id("Choose a person.") });
const reasonSchema = taskId.extend({ reason: z.string().max(2000) });
const photoSchema = z.object({ name: z.string().min(1).max(255), bytes: z.instanceof(Buffer) });
const progressSchema = taskId.extend({
  percentage: z.number().optional(),
  note: optionalText(2000),
  photos: z.array(photoSchema).max(5, "At most 5 photos at a time.").default([]),
});

// ───────────── Scope and rights ─────────────

// Tasks the caller may see (§4.2): those of projects they see, and those assigned to them.
function taskScope(ctx: AccessContext): Prisma.TaskWhereInput {
  return { OR: [{ project: projectScope(ctx) }, { assigneeId: ctx.userId }] };
}

async function rightsOn(db: Tx | typeof prisma, ctx: AccessContext, projectId: string) {
  const own = can(ctx, "task.manage_own_projects") || can(ctx, "task.review_own_projects");
  const manages = own ? await managesProject(db, ctx, projectId) : false;
  return {
    canManage: can(ctx, "task.manage") || (can(ctx, "task.manage_own_projects") && manages),
    canReview: can(ctx, "task.review") || (can(ctx, "task.review_own_projects") && manages),
  };
}

const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));
const isOverdue = (task: { dueDate: Date | null; status: string }) =>
  task.dueDate !== null && task.status !== "completed" && task.dueDate < startOfToday();

// ───────────── Create ─────────────

export async function createTask(ctx: AccessContext, input: TaskInput) {
  const data = parseInput(createSchema, input);
  return prisma.$transaction(async (tx) => {
    const project = await findVisibleProject(tx, ctx, data.projectId);
    if (!project) throw new NotFoundError();
    if (!(await rightsOn(tx, ctx, project.id)).canManage) {
      throw new ForbiddenError("You may not create tasks on this project.");
    }
    if (data.elevatorId && !(await findProjectElevator(tx, project.id, data.elevatorId))) {
      throw new ValidationError("elevator_not_of_project", "This elevator does not belong to the project.");
    }
    if (data.assigneeId) await assignableOrThrow(tx, data.assigneeId);

    const task = await tx.task.create({
      data: {
        reference: await nextReference(tx, "TSK", { width: 4 }),
        projectId: project.id,
        elevatorId: data.elevatorId,
        title: data.title,
        description: data.description,
        priority: data.priority,
        startDate: data.startDate,
        dueDate: data.dueDate,
        requiresApproval: data.requiresApproval,
        requiredForCompletion: data.requiredForCompletion,
        createdById: ctx.userId,
        assigneeId: data.assigneeId,
        status: data.assigneeId ? "assigned" : "todo",
      },
    });
    await tx.taskStatusHistory.create({
      data: { taskId: task.id, action: "created", toStatus: "todo", actorId: ctx.userId },
    });
    if (data.assigneeId) {
      await tx.taskStatusHistory.create({
        data: {
          taskId: task.id,
          action: "assigned",
          fromStatus: "todo",
          toStatus: "assigned",
          toAssigneeId: data.assigneeId,
          actorId: ctx.userId,
        },
      });
      await notifyAssignee(tx, task, project, "task.assigned", `New task: ${task.title}`);
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "task.created",
      entityType: "task",
      entityId: task.id,
      projectId: project.id,
      changes: { reference: task.reference, projectId: project.id, assigneeId: data.assigneeId ?? null },
    });
    return task;
  });
}

async function assignableOrThrow(tx: Tx, userId: string) {
  const person = await findAssignableUser(tx, userId);
  if (!person) throw new ValidationError("user_not_assignable", "Only an active employee can be given a task.");
  return person;
}

type ProjectRef = { id: string; name: string; reference: string };
type TaskRef = { id: string; reference: string; title: string; assigneeId: string | null };

async function notifyAssignee(tx: Tx, task: TaskRef, project: ProjectRef, type: string, title: string, body?: string) {
  if (!task.assigneeId) return;
  await notify(tx, {
    recipientIds: [task.assigneeId],
    type,
    title,
    body: body ?? `${task.reference}, project ${project.name}.`,
    linkPath: `/field/tasks/${task.id}`,
    entityType: "task",
    entityId: task.id,
  });
}

// Everyone who may approve the task, except the person who just submitted it.
async function notifyReviewers(tx: Tx, ctx: AccessContext, task: TaskRef, project: ProjectRef) {
  const reviewers = new Set([
    ...(await listActiveUserIdsWithPermission(tx, "task.review")),
    ...(await listProjectManagerIds(tx, project.id)),
  ]);
  reviewers.delete(ctx.userId);
  await notify(tx, {
    recipientIds: [...reviewers],
    type: "task.awaiting_approval",
    title: `Task awaiting approval: ${task.title}`,
    body: `${task.reference}, project ${project.name}.`,
    linkPath: `/admin/tasks/${task.id}`,
    entityType: "task",
    entityId: task.id,
  });
}

// ───────────── Transitions ─────────────

type Extra = { photos?: { name: string; bytes: Buffer }[] };

async function transition(ctx: AccessContext, taskIdValue: string, action: TaskAction, input: TaskActionInput, extra: Extra = {}) {
  return prisma.$transaction(async (tx) => {
    // One transition at a time per task: the row is locked until this one is saved.
    await tx.$queryRaw`SELECT 1 FROM "tasks" WHERE "id" = ${taskIdValue}::uuid FOR UPDATE`;
    const task = await tx.task.findFirst({
      where: { AND: [taskScope(ctx), { id: taskIdValue }] },
      include: { project: { select: { id: true, name: true, reference: true } } },
    });
    if (!task) throw new NotFoundError();
    // A step task is approved by those who move projects (the owner and the
    // administrators): its approval moves the project to the next step.
    if (action === "approve" && task.stageId && !can(ctx, "project.create")) {
      throw new ForbiddenError("Only the owner can approve a project step.");
    }

    const actor: TaskActor = { isAssignee: task.assigneeId === ctx.userId, ...(await rightsOn(tx, ctx, task.projectId)) };
    const result = nextTaskState(
      { status: task.status as TaskStatus, requiresApproval: task.requiresApproval, hasAssignee: task.assigneeId !== null },
      action,
      actor,
      input,
    );
    if (!result.ok) {
      throw result.code === "not_allowed" ? new ForbiddenError(result.message) : new ValidationError(result.code, result.message);
    }

    const note = input.note?.trim() || undefined;
    const change: Prisma.TaskUncheckedUpdateInput = { status: result.status };
    let historyNote: string | undefined = note;

    if (action === "assign") {
      if (input.assigneeId === task.assigneeId) {
        throw new ValidationError("already_assigned", "The task is already assigned to this person.");
      }
      await assignableOrThrow(tx, input.assigneeId!);
      change.assigneeId = input.assigneeId;
    }
    if (action === "progress") {
      if (input.percentage !== undefined) change.completionPct = input.percentage;
      historyNote = input.percentage !== undefined ? `${input.percentage} %` : undefined;
      const comment = await tx.taskComment.create({
        data: { taskId: task.id, authorId: ctx.userId, kind: "progress_note", body: note ?? "Photo added" },
      });
      for (const photo of extra.photos ?? []) {
        const file = await storeFile(ctx, photo);
        await tx.taskAttachment.create({
          data: { taskId: task.id, fileId: file.id, commentId: comment.id, uploadedById: ctx.userId },
        });
      }
    }
    if (result.status === "completed") change.completionPct = 100;

    const updated = await tx.task.update({ where: { id: task.id }, data: change });
    await tx.taskStatusHistory.create({
      data: {
        taskId: task.id,
        action: result.history,
        fromStatus: task.status,
        toStatus: result.status,
        fromAssigneeId: action === "assign" ? task.assigneeId : undefined,
        toAssigneeId: action === "assign" ? input.assigneeId : undefined,
        actorId: ctx.userId,
        note: historyNote,
      },
    });

    if (action === "assign") await notifyAssignee(tx, updated, task.project, "task.assigned", `New task: ${task.title}`);
    if (action === "complete" && result.status === "pending_approval") await notifyReviewers(tx, ctx, updated, task.project);
    if (action === "approve") await notifyAssignee(tx, updated, task.project, "task.approved", `Task approved: ${task.title}`);
    if (action === "reject") {
      await notifyAssignee(tx, updated, task.project, "task.rejected", `Task returned for correction: ${task.title}`, note);
    }

    await writeAudit(tx, {
      actorId: ctx.userId,
      action: `task.${result.history}`,
      entityType: "task",
      entityId: task.id,
      projectId: task.projectId,
      changes: { reference: task.reference, from: task.status, to: result.status, ...(action === "assign" ? { assigneeId: input.assigneeId } : {}) },
    });

    // An approved step: the project goes to the next step, and that step's
    // task goes to the project chief, in the same transaction.
    let movedTo: { id: string; key: string; label: string; toChief: boolean } | null = null;
    if (action === "approve" && task.stageId) {
      const next = await advanceProjectStageIn(tx, ctx.userId, task.projectId, task.stageId, `Step approved: ${task.reference}`);
      if (next) {
        const stepTask = await ensureStepTaskIn(tx, ctx.userId, task.projectId);
        movedTo = { ...next, toChief: Boolean(stepTask?.assigneeId) };
      }
    }
    return { ...updated, movedTo };
  });
}

export async function assignTask(ctx: AccessContext, input: z.input<typeof assignSchema>) {
  const data = parseInput(assignSchema, input);
  return transition(ctx, data.taskId, "assign", { assigneeId: data.assigneeId });
}

export async function startTask(ctx: AccessContext, input: z.input<typeof taskId>) {
  return transition(ctx, parseInput(taskId, input).taskId, "start", {});
}

// Percentage, note and photos, in any combination with at least one of them.
export async function reportTaskProgress(ctx: AccessContext, input: z.input<typeof progressSchema>) {
  const data = parseInput(progressSchema, input);
  const note = data.note ?? (data.photos.length > 0 ? "Photo added" : undefined);
  return transition(ctx, data.taskId, "progress", { percentage: data.percentage, note }, { photos: data.photos });
}

export async function blockTask(ctx: AccessContext, input: z.input<typeof reasonSchema>) {
  const data = parseInput(reasonSchema, input);
  return transition(ctx, data.taskId, "block", { note: data.reason });
}

export async function unblockTask(ctx: AccessContext, input: z.input<typeof taskId>) {
  return transition(ctx, parseInput(taskId, input).taskId, "unblock", {});
}

export async function completeTask(ctx: AccessContext, input: z.input<typeof taskId>) {
  return transition(ctx, parseInput(taskId, input).taskId, "complete", {});
}

export async function approveTask(ctx: AccessContext, input: z.input<typeof taskId>) {
  return transition(ctx, parseInput(taskId, input).taskId, "approve", {});
}

export async function rejectTask(ctx: AccessContext, input: z.input<typeof reasonSchema>) {
  const data = parseInput(reasonSchema, input);
  return transition(ctx, data.taskId, "reject", { note: data.reason });
}

export async function resumeTask(ctx: AccessContext, input: z.input<typeof taskId>) {
  return transition(ctx, parseInput(taskId, input).taskId, "resume", {});
}

// ───────────── Reading ─────────────

const name = { select: { employeeProfile: { select: { fullName: true } } } } as const;
const fullName = (user: { employeeProfile: { fullName: string } | null } | null) => user?.employeeProfile?.fullName ?? null;

const ACTIONS: TaskAction[] = ["assign", "start", "progress", "block", "unblock", "complete", "approve", "reject", "resume"];

export async function getTask(ctx: AccessContext, taskIdValue: string) {
  if (!isUuid(taskIdValue)) throw new NotFoundError();
  const task = await prisma.task.findFirst({
    where: { AND: [taskScope(ctx), { id: taskIdValue }] },
    include: {
      project: { select: { id: true, name: true, reference: true } },
      elevator: { select: { id: true, reference: true } },
      assignee: name,
      createdBy: name,
      history: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { actor: name, fromAssignee: name, toAssignee: name },
      },
      comments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { author: name, attachments: { include: { file: { select: { originalName: true } } } } },
      },
    },
  });
  if (!task) throw new NotFoundError();

  const actor: TaskActor = { isAssignee: task.assigneeId === ctx.userId, ...(await rightsOn(prisma, ctx, task.projectId)) };
  const state = { status: task.status as TaskStatus, requiresApproval: task.requiresApproval, hasAssignee: task.assigneeId !== null };
  // What this person can do now, asked from the same state machine that will decide.
  const allowed = Object.fromEntries(
    ACTIONS.map((action) => [action, nextTaskState(state, action, actor, { assigneeId: "x", note: "x", percentage: 1 }).ok]),
  ) as Record<TaskAction, boolean>;

  return {
    id: task.id,
    reference: task.reference,
    title: task.title,
    description: task.description,
    status: task.status as TaskStatus,
    priority: task.priority,
    completionPct: task.completionPct,
    requiresApproval: task.requiresApproval,
    requiredForCompletion: task.requiredForCompletion,
    startDate: task.startDate,
    dueDate: task.dueDate,
    overdue: isOverdue(task),
    project: task.project,
    elevator: task.elevator,
    assignee: task.assigneeId ? { id: task.assigneeId, fullName: fullName(task.assignee) ?? "Unknown" } : null,
    createdByName: fullName(task.createdBy) ?? "Unknown",
    createdAt: task.createdAt,
    allowed,
    history: task.history.map((entry) => ({
      id: entry.id,
      action: entry.action,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      actorName: fullName(entry.actor) ?? "Unknown",
      fromAssigneeName: fullName(entry.fromAssignee),
      toAssigneeName: fullName(entry.toAssignee),
      note: entry.note,
      at: entry.createdAt,
    })),
    updates: task.comments.map((comment) => ({
      id: comment.id,
      kind: comment.kind,
      body: comment.body,
      authorName: fullName(comment.author) ?? "Unknown",
      at: comment.createdAt,
      photos: comment.attachments.map((attachment) => ({ fileId: attachment.fileId, name: attachment.file.originalName })),
    })),
  };
}

const listRow = {
  project: { select: { id: true, name: true } },
  assignee: name,
} as const;

function toRow(task: Prisma.TaskGetPayload<{ include: typeof listRow }>) {
  return {
    id: task.id,
    reference: task.reference,
    title: task.title,
    status: task.status as TaskStatus,
    priority: task.priority,
    completionPct: task.completionPct,
    requiredForCompletion: task.requiredForCompletion,
    dueDate: task.dueDate,
    overdue: isOverdue(task),
    projectId: task.project.id,
    projectName: task.project.name,
    assigneeName: fullName(task.assignee),
    // The project step the task carries, if any.
    stageId: task.stageId,
  };
}

// Earliest deadline first; tasks without a deadline after those with one.
const byDeadline: Prisma.TaskOrderByWithRelationInput[] = [
  { dueDate: { sort: "asc", nulls: "last" } },
  { createdAt: "asc" },
  { reference: "asc" },
];

// The caller's own tasks (field dashboard, CHF-12).
export async function listMyTasks(ctx: AccessContext) {
  const tasks = await prisma.task.findMany({ where: { assigneeId: ctx.userId }, orderBy: byDeadline, include: listRow });
  return tasks.map(toRow);
}

export async function listProjectTasks(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId) || !(await findVisibleProject(prisma, ctx, projectId))) throw new NotFoundError();
  const tasks = await prisma.task.findMany({ where: { projectId }, orderBy: byDeadline, include: listRow });
  return tasks.map(toRow);
}

// The views of the task list (TSK-12). "Upcoming" is what is due from today
// to seven days ahead and not completed (docs/ASSUMPTIONS.md A-57).
export const TASK_VIEWS = ["open", "overdue", "upcoming", "blocked", "pending_approval", "completed"] as const;
export type TaskView = (typeof TASK_VIEWS)[number];
const UPCOMING_DAYS = 7;
const MAX_TASK_ROWS = 300;

function viewWhere(view: TaskView): Prisma.TaskWhereInput {
  const today = startOfToday();
  if (view === "open") return { status: { not: "completed" } };
  if (view === "overdue") return { status: { not: "completed" }, dueDate: { lt: today } };
  if (view === "upcoming") {
    const last = new Date(today);
    last.setUTCDate(last.getUTCDate() + UPCOMING_DAYS);
    return { status: { not: "completed" }, dueDate: { gte: today, lte: last } };
  }
  return { status: view };
}

const listFilterSchema = z.object({
  view: z.enum(TASK_VIEWS).optional(),
  projectId: id("Unknown filter value.").optional(),
  assigneeId: id("Unknown filter value.").optional(),
});
export type TaskListFilter = z.input<typeof listFilterSchema>;

// Every task the caller may see, across projects (TSK-11), narrowed by a view,
// a project and the person holding the task. The filters only narrow: they are
// always applied on top of what the caller may see.
export async function listTasks(ctx: AccessContext, rawFilter: TaskListFilter = {}) {
  const filter = parseInput(listFilterSchema, rawFilter);
  const tasks = await prisma.task.findMany({
    where: {
      AND: [taskScope(ctx), filter.view ? viewWhere(filter.view) : {}],
      projectId: filter.projectId,
      assigneeId: filter.assigneeId,
    },
    orderBy: byDeadline,
    take: MAX_TASK_ROWS,
    include: listRow,
  });
  return tasks.map(toRow);
}

// The projects and the people that have a task the caller may see, by name.
async function taskOwners(ctx: AccessContext) {
  const scope = taskScope(ctx);
  const [projects, people] = await Promise.all([
    prisma.task.findMany({ where: scope, distinct: ["projectId"], select: { project: { select: { id: true, name: true } } } }),
    prisma.task.findMany({
      where: { AND: [scope, { assigneeId: { not: null } }] },
      distinct: ["assigneeId"],
      select: { assigneeId: true, assignee: name },
    }),
  ]);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return {
    projects: projects.map((row) => row.project).sort(byName),
    people: people.map((row) => ({ id: row.assigneeId!, name: fullName(row.assignee) ?? "Unknown" })).sort(byName),
  };
}

export const listTaskFilterOptions = taskOwners;

type Figures = { total: number; completed: number; open: number; overdue: number };
const noFigures = (): Figures => ({ total: 0, completed: 0, open: 0, overdue: 0 });

// How the work stands, per project and per person holding it (TSK-13): all
// tasks, completed, open and late, among the tasks the caller may see. Tasks
// nobody holds are counted on a last line without a person.
export async function getTaskStatistics(ctx: AccessContext) {
  const scope = taskScope(ctx);
  const late: Prisma.TaskWhereInput = { AND: [scope, viewWhere("overdue")] };
  const count = { _all: true } as const;
  const [owners, projectStatus, projectLate, personStatus, personLate] = await Promise.all([
    taskOwners(ctx),
    prisma.task.groupBy({ by: ["projectId", "status"], where: scope, _count: count }),
    prisma.task.groupBy({ by: ["projectId"], where: late, _count: count }),
    prisma.task.groupBy({ by: ["assigneeId", "status"], where: scope, _count: count }),
    prisma.task.groupBy({ by: ["assigneeId"], where: late, _count: count }),
  ]);

  const tally = (rows: { key: string | null; status?: string; n: number }[]) => {
    const figures = new Map<string | null, Figures>();
    for (const row of rows) {
      const entry = figures.get(row.key) ?? noFigures();
      if (row.status === undefined) entry.overdue += row.n;
      else {
        entry.total += row.n;
        if (row.status === "completed") entry.completed += row.n;
        else entry.open += row.n;
      }
      figures.set(row.key, entry);
    }
    return figures;
  };
  const projects = tally([
    ...projectStatus.map((row) => ({ key: row.projectId, status: row.status, n: row._count._all })),
    ...projectLate.map((row) => ({ key: row.projectId, n: row._count._all })),
  ]);
  const people = tally([
    ...personStatus.map((row) => ({ key: row.assigneeId, status: row.status, n: row._count._all })),
    ...personLate.map((row) => ({ key: row.assigneeId, n: row._count._all })),
  ]);
  const nobody = people.get(null);
  return {
    byProject: owners.projects.map((project) => ({ ...project, ...(projects.get(project.id) ?? noFigures()) })),
    byPerson: [
      ...owners.people.map((person) => ({ id: person.id as string | null, name: person.name as string | null, ...(people.get(person.id) ?? noFigures()) })),
      ...(nobody ? [{ id: null, name: null, ...nobody }] : []),
    ],
  };
}

// Tasks waiting for a decision the caller is allowed to take (dashboard,
// "needs you"): work to approve, blocked work and tasks nobody holds. Holders
// of the general permission get every project; holders of the "own projects"
// permission get the projects they manage. A person never reviews their own task.
export async function listTasksNeedingAttention(ctx: AccessContext) {
  const managed: Prisma.ProjectWhereInput = {
    ...projectScope(ctx),
    assignments: { some: { userId: ctx.userId, assignmentRole: "manager", endedAt: null } },
  };
  const within = (general: PermissionKey, own: PermissionKey): Prisma.ProjectWhereInput | null =>
    can(ctx, general) ? projectScope(ctx) : can(ctx, own) ? managed : null;
  const reviewable = within("task.review", "task.review_own_projects");
  const manageable = within("task.manage", "task.manage_own_projects");

  const [toReview, blocked, unassigned] = await Promise.all([
    reviewable
      ? prisma.task.findMany({
          where: { status: "pending_approval", project: reviewable, NOT: { assigneeId: ctx.userId } },
          orderBy: byDeadline,
          include: listRow,
        })
      : [],
    manageable
      ? prisma.task.findMany({
          where: { status: "blocked", project: manageable },
          orderBy: byDeadline,
          include: { ...listRow, history: { where: { toStatus: "blocked" }, orderBy: { createdAt: "desc" }, take: 1, select: { note: true } } },
        })
      : [],
    manageable
      ? prisma.task.findMany({
          where: { assigneeId: null, status: { not: "completed" }, project: manageable },
          orderBy: byDeadline,
          include: listRow,
        })
      : [],
  ]);
  return {
    toReview: toReview.map(toRow),
    blocked: blocked.map((task) => ({ ...toRow(task), blockedReason: task.history[0]?.note ?? null })),
    unassigned: unassigned.map(toRow),
  };
}

// How many tasks each project has, among the tasks the caller may see
// (project list: progress of each project).
export async function summarizeTasksByProject(ctx: AccessContext) {
  const groups = await prisma.task.groupBy({ by: ["projectId", "status"], where: taskScope(ctx), _count: { _all: true } });
  const summary: Record<string, { total: number; completed: number; open: number }> = {};
  for (const group of groups) {
    const entry = (summary[group.projectId] ??= { total: 0, completed: 0, open: 0 });
    entry.total += group._count._all;
    if (group.status === "completed") entry.completed += group._count._all;
    else entry.open += group._count._all;
  }
  return summary;
}

// Whether the caller may create and assign tasks on a project they already see.
export async function mayManageTasks(ctx: AccessContext, projectId: string): Promise<boolean> {
  return (await rightsOn(prisma, ctx, projectId)).canManage;
}

// A photo attached to a task opens for whoever may see that task.
registerFileAccessRule(async (ctx, fileId) => {
  const attachment = await prisma.taskAttachment.findFirst({
    where: { fileId, task: taskScope(ctx) },
    select: { id: true },
  });
  return attachment !== null;
});

// ── Answer for the completion workflow ──

// The tasks marked "required for completion" that are not completed yet.
export function listOpenRequiredTasks(db: Tx | typeof prisma, projectId: string) {
  return db.task.findMany({
    where: { projectId, requiredForCompletion: true, status: { not: "completed" } },
    orderBy: { reference: "asc" },
    select: { id: true, title: true, reference: true },
  });
}
