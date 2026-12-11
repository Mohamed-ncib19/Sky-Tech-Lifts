import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { projectScope } from "./scope";

// The lifecycle of a project (PRJ-02). A project is in one stage at a time;
// every move is kept in an append-only history. The list of stages is
// configuration: stages are added, renamed, reordered and switched off, never
// deleted, because the history of old projects names them.

// ───────────── Moving a project ─────────────

const moveSchema = z.object({
  projectId: z.string(),
  stageId: z.string(),
  note: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((value) => value || undefined),
});

// People who edit projects move them. Any stage in use may be chosen, earlier
// ones too: a move made by mistake is corrected by moving back.
export async function moveProjectToStage(ctx: AccessContext, input: z.input<typeof moveSchema>): Promise<void> {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const { projectId, stageId, note } = parseInput(moveSchema, input);
  if (!isUuid(projectId)) throw new NotFoundError();
  const unavailable = () => new ValidationError("stage_not_available", "This stage is not in use. Choose another one.");
  if (!isUuid(stageId)) throw unavailable();

  await prisma.$transaction(async (tx) => {
    const project = await tx.project.findFirst({
      where: { ...projectScope(ctx), id: projectId },
      select: { id: true, stageId: true, stage: { select: { label: true } } },
    });
    if (!project) throw new NotFoundError();
    if (project.stageId === stageId) throw new ValidationError("same_stage", "The project is already in this stage.");
    const stage = await tx.projectStage.findFirst({ where: { id: stageId, isActive: true }, select: { id: true, label: true } });
    if (!stage) throw unavailable();

    // Guarded update: of two simultaneous moves, the second sees the new stage.
    const moved = await tx.project.updateMany({ where: { id: projectId, stageId: project.stageId }, data: { stageId } });
    if (moved.count !== 1) throw new ValidationError("stage_changed", "The stage was just changed by someone else. Look again.");
    await tx.projectStageHistory.create({ data: { projectId, fromStageId: project.stageId, toStageId: stageId, actorId: ctx.userId, note } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.stage_changed",
      entityType: "project",
      entityId: projectId,
      projectId,
      changes: { from: project.stage.label, to: stage.label },
    });
  });
}

// ───────────── Steps carried by tasks ─────────────

// The step an open project stands in, for the tasks module, which gives each
// step to the project chief as a task. Not a screen's read: the caller decides
// who may act on it.
export async function findProjectStepIn(db: Tx, projectId: string) {
  return db.project.findFirst({
    where: { id: projectId, archivedAt: null },
    select: { id: true, name: true, reference: true, status: true, stage: { select: { id: true, key: true, label: true, description: true } } },
  });
}

// The approval of a step: the project goes to the next step in use, in the
// caller's transaction, written in its history like any other move. Null when
// the project is no longer in that step (moved by hand meanwhile) or the step
// was the last one. The caller has checked that the actor may move projects.
export async function advanceProjectStageIn(tx: Tx, actorId: string, projectId: string, fromStageId: string, note: string) {
  const project = await tx.project.findFirst({
    where: { id: projectId, stageId: fromStageId, archivedAt: null },
    select: { stage: { select: { label: true, sortOrder: true } } },
  });
  if (!project) return null;
  const next = await tx.projectStage.findFirst({
    where: { isActive: true, sortOrder: { gt: project.stage.sortOrder } },
    orderBy: { sortOrder: "asc" },
    select: { id: true, key: true, label: true },
  });
  if (!next) return null;
  // Guarded update, as for a move by hand.
  const moved = await tx.project.updateMany({ where: { id: projectId, stageId: fromStageId }, data: { stageId: next.id } });
  if (moved.count !== 1) return null;
  await tx.projectStageHistory.create({ data: { projectId, fromStageId, toStageId: next.id, actorId, note } });
  await writeAudit(tx, {
    actorId,
    action: "project.stage_changed",
    entityType: "project",
    entityId: projectId,
    projectId,
    changes: { from: project.stage.label, to: next.label },
  });
  return next;
}

// The moves of a project, newest first, for anyone who sees the project.
export async function listProjectStageHistory(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const project = await prisma.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    select: {
      stageHistory: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          note: true,
          createdAt: true,
          fromStage: { select: { label: true } },
          toStage: { select: { label: true } },
          actor: { select: { employeeProfile: { select: { fullName: true } } } },
        },
      },
    },
  });
  if (!project) throw new NotFoundError();
  return project.stageHistory.map((line) => ({
    id: line.id,
    fromLabel: line.fromStage?.label ?? null,
    toLabel: line.toStage.label,
    actorName: line.actor?.employeeProfile?.fullName ?? null,
    note: line.note,
    at: line.createdAt,
  }));
}

// ───────────── The list of stages ─────────────

function assertConfigures(ctx: AccessContext) {
  if (!can(ctx, "system.settings.manage")) throw new ForbiddenError();
}

const labelSchema = z.object({ label: z.string().trim().min(1, "The name of the stage is required.").max(80) });

// Every stage in order, with the number of projects that are in it now.
export async function listProjectStages(ctx: AccessContext) {
  assertConfigures(ctx);
  const rows = await prisma.projectStage.findMany({
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    select: { id: true, label: true, isActive: true, _count: { select: { projects: { where: { archivedAt: null } } } } },
  });
  return rows.map(({ _count, ...stage }) => ({ ...stage, projectCount: _count.projects }));
}

async function assertLabelFree(label: string, exceptId?: string) {
  const taken = await prisma.projectStage.findFirst({
    where: { label: { equals: label, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  if (taken) throw new ValidationError("stage_exists", "A stage with this name exists already.");
}

async function stageOrNotFound(stageId: string) {
  if (!isUuid(stageId)) throw new NotFoundError();
  const stage = await prisma.projectStage.findUnique({ where: { id: stageId } });
  if (!stage) throw new NotFoundError();
  return stage;
}

// A new stage goes to the end of the list.
export async function addProjectStage(ctx: AccessContext, input: z.input<typeof labelSchema>) {
  assertConfigures(ctx);
  const { label } = parseInput(labelSchema, input);
  await assertLabelFree(label);
  return prisma.$transaction(async (tx) => {
    const last = await tx.projectStage.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
    // The key is an internal name that never changes; the label is what people read.
    const stage = await tx.projectStage.create({ data: { key: `stage_${crypto.randomUUID()}`, label, sortOrder: (last?.sortOrder ?? 0) + 10 } });
    await writeAudit(tx, { actorId: ctx.userId, action: "project_stage.created", entityType: "project_stage", entityId: stage.id, changes: { label } });
    return { id: stage.id, label: stage.label };
  });
}

export async function renameProjectStage(ctx: AccessContext, stageId: string, input: z.input<typeof labelSchema>): Promise<void> {
  assertConfigures(ctx);
  const { label } = parseInput(labelSchema, input);
  const stage = await stageOrNotFound(stageId);
  if (stage.label === label) return;
  await assertLabelFree(label, stageId);
  await prisma.$transaction(async (tx) => {
    await tx.projectStage.update({ where: { id: stageId }, data: { label } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project_stage.renamed",
      entityType: "project_stage",
      entityId: stageId,
      changes: { from: stage.label, to: label },
    });
  });
}

// A stage that is switched off is no longer offered. It cannot be switched off
// while a project is in it, and one stage always stays in use.
export async function setProjectStageActive(ctx: AccessContext, stageId: string, isActive: boolean): Promise<void> {
  assertConfigures(ctx);
  const stage = await stageOrNotFound(stageId);
  if (stage.isActive === isActive) return;
  await prisma.$transaction(async (tx) => {
    if (!isActive) {
      const [inUse, others] = await Promise.all([
        tx.project.count({ where: { stageId } }),
        tx.projectStage.count({ where: { isActive: true, NOT: { id: stageId } } }),
      ]);
      if (inUse > 0) {
        throw new ValidationError("stage_in_use", `${inUse} ${inUse === 1 ? "project is" : "projects are"} in this stage. Move ${inUse === 1 ? "it" : "them"} to another stage first.`);
      }
      if (others === 0) throw new ValidationError("stage_in_use", "This is the only stage in use. Switch another one on first.");
    }
    await tx.projectStage.update({ where: { id: stageId }, data: { isActive } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: isActive ? "project_stage.switched_on" : "project_stage.switched_off",
      entityType: "project_stage",
      entityId: stageId,
      changes: { label: stage.label },
    });
  });
}

// Moves a stage one place up or down. Nothing happens at the end of the list.
export async function reorderProjectStage(ctx: AccessContext, stageId: string, direction: "up" | "down"): Promise<void> {
  assertConfigures(ctx);
  const stage = await stageOrNotFound(stageId);
  await prisma.$transaction(async (tx) => {
    const all = await tx.projectStage.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }], select: { id: true } });
    const from = all.findIndex((entry) => entry.id === stageId);
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= all.length) return;
    [all[from], all[to]] = [all[to], all[from]];
    // Renumber the whole list: positions stay distinct whatever they were before.
    await Promise.all(all.map((entry, index) => tx.projectStage.update({ where: { id: entry.id }, data: { sortOrder: (index + 1) * 10 } })));
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project_stage.reordered",
      entityType: "project_stage",
      entityId: stageId,
      changes: { label: stage.label, direction },
    });
  });
}

// The projects standing in the "maintenance" stage, for the maintenance
// module, which opens their maintenance contract: the customer, the elevators
// and who moved the project there. With an id, that project only. Not a
// screen's read: the caller decides who may act on it.
export async function listProjectsInMaintenance(db: Tx, projectId?: string) {
  const rows = await db.project.findMany({
    where: { archivedAt: null, stage: { key: "maintenance" }, ...(projectId ? { id: projectId } : {}) },
    orderBy: { reference: "asc" },
    select: {
      id: true,
      reference: true,
      name: true,
      customerId: true,
      createdById: true,
      elevators: { orderBy: { reference: "asc" }, select: { id: true } },
      stageHistory: {
        where: { toStage: { key: "maintenance" } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { actorId: true },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    name: row.name,
    customerId: row.customerId,
    elevatorIds: row.elevators.map((elevator) => elevator.id),
    movedById: row.stageHistory[0]?.actorId ?? row.createdById,
  }));
}
