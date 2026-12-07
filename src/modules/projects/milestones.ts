import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { managesProject, projectScope } from "./scope";

// Milestones of a project (P3-002): the steps the project goes through, each
// with an optional date. The progress of the project is the share that is done.

const addSchema = z.object({
  projectId: z.string().refine(isUuid, "Unknown project."),
  title: z.string().trim().min(1, "Give the milestone a name.").max(200),
  dueDate: z.date().optional(),
});

async function visible(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const project = await prisma.project.findFirst({ where: { ...projectScope(ctx), id: projectId }, select: { id: true } });
  if (!project) throw new NotFoundError();
  return project;
}

// People who create projects, and the managers of this project.
async function assertMayPlan(ctx: AccessContext, projectId: string) {
  if (can(ctx, "project.create")) return;
  if (can(ctx, "project.assign_own") && (await managesProject(prisma, ctx, projectId))) return;
  throw new ForbiddenError();
}

export async function listMilestones(ctx: AccessContext, projectId: string) {
  await visible(ctx, projectId);
  const today = new Date(new Date().toISOString().slice(0, 10));
  const rows = await prisma.projectMilestone.findMany({
    where: { projectId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, dueDate: true, doneAt: true },
  });
  const milestones = rows.map((row) => ({ ...row, late: row.doneAt === null && row.dueDate !== null && row.dueDate < today }));
  const mayPlan = can(ctx, "project.create") || (can(ctx, "project.assign_own") && (await managesProject(prisma, ctx, projectId)));
  return { milestones, done: rows.filter((row) => row.doneAt).length, total: rows.length, mayPlan };
}

export async function addMilestone(ctx: AccessContext, input: z.input<typeof addSchema>) {
  const data = parseInput(addSchema, input);
  await visible(ctx, data.projectId);
  await assertMayPlan(ctx, data.projectId);
  return prisma.$transaction(async (tx) => {
    const last = await tx.projectMilestone.aggregate({ where: { projectId: data.projectId }, _max: { position: true } });
    const milestone = await tx.projectMilestone.create({ data: { ...data, position: (last._max.position ?? 0) + 1 } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.milestone_added",
      entityType: "project",
      entityId: data.projectId,
      projectId: data.projectId,
      changes: { title: milestone.title },
    });
    return milestone;
  });
}

async function own(ctx: AccessContext, milestoneId: string) {
  if (!isUuid(milestoneId)) throw new NotFoundError();
  const milestone = await prisma.projectMilestone.findFirst({ where: { id: milestoneId, project: projectScope(ctx) } });
  if (!milestone) throw new NotFoundError();
  await assertMayPlan(ctx, milestone.projectId);
  return milestone;
}

export async function setMilestoneDone(ctx: AccessContext, milestoneId: string, done: boolean) {
  const milestone = await own(ctx, milestoneId);
  if ((milestone.doneAt !== null) === done) return;
  await prisma.$transaction(async (tx) => {
    await tx.projectMilestone.update({
      where: { id: milestone.id },
      data: done ? { doneAt: new Date(), doneById: ctx.userId } : { doneAt: null, doneById: null },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: done ? "project.milestone_reached" : "project.milestone_reopened",
      entityType: "project",
      entityId: milestone.projectId,
      projectId: milestone.projectId,
      changes: { title: milestone.title },
    });
  });
}

export async function removeMilestone(ctx: AccessContext, milestoneId: string) {
  const milestone = await own(ctx, milestoneId);
  await prisma.$transaction(async (tx) => {
    await tx.projectMilestone.delete({ where: { id: milestone.id } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.milestone_removed",
      entityType: "project",
      entityId: milestone.projectId,
      projectId: milestone.projectId,
      changes: { title: milestone.title },
    });
  });
}
