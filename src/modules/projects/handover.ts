import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { projectScope } from "./scope";

// Handover of a completed project to its customer and what follows it
// (P6-009). Recorded once, only when the project is completed.

const handoverSchema = z
  .object({
    projectId: z.string().refine(isUuid, "Unknown project."),
    handoverDate: z.date({ error: "Choose the day of the handover." }),
    receivedByName: z.string().trim().min(1, "Say who received the installation.").max(200),
    receivedByRole: z.string().trim().max(100).optional().transform((value) => value || undefined),
    warrantyStart: z.date().optional(),
    warrantyEnd: z.date().optional(),
    notes: z.string().trim().max(2000).optional().transform((value) => value || undefined),
  })
  .refine((data) => !data.warrantyStart || !data.warrantyEnd || data.warrantyEnd >= data.warrantyStart, {
    message: "The warranty cannot end before it starts.",
  });
const noteSchema = z.object({
  projectId: z.string().refine(isUuid, "Unknown project."),
  body: z.string().trim().min(1, "Write what happened.").max(2000),
});

async function projectOf(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const project = await prisma.project.findFirst({ where: { ...projectScope(ctx), id: projectId }, select: { id: true, status: true } });
  if (!project) throw new NotFoundError();
  return project;
}

export async function getHandover(ctx: AccessContext, projectId: string) {
  const project = await projectOf(ctx, projectId);
  const [handover, notes] = await Promise.all([
    prisma.projectHandover.findUnique({ where: { projectId } }),
    prisma.afterSalesNote.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, body: true, createdAt: true, createdBy: { select: { employeeProfile: { select: { fullName: true } } } } },
    }),
  ]);
  return {
    eligible: project.status === "completed",
    mayRecord: can(ctx, "project.create"),
    handover,
    notes: notes.map((note) => ({ id: note.id, body: note.body, at: note.createdAt, authorName: note.createdBy.employeeProfile?.fullName ?? "Unknown" })),
  };
}

export async function recordHandover(ctx: AccessContext, input: z.input<typeof handoverSchema>) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const data = parseInput(handoverSchema, input);
  const project = await projectOf(ctx, data.projectId);
  if (project.status !== "completed") throw new ValidationError("project_not_completed", "The handover is recorded once the project is completed.");
  return prisma.$transaction(async (tx) => {
    if (await tx.projectHandover.findUnique({ where: { projectId: project.id }, select: { id: true } })) {
      throw new ValidationError("handover_exists", "The handover of this project is already recorded.");
    }
    const handover = await tx.projectHandover.create({ data: { ...data, recordedById: ctx.userId } });
    // The warranty of the project's elevators starts with the handover.
    if (data.warrantyStart || data.warrantyEnd) {
      await tx.elevator.updateMany({
        where: { projectId: project.id },
        data: { warrantyStart: data.warrantyStart, warrantyEnd: data.warrantyEnd },
      });
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.handed_over",
      entityType: "project",
      entityId: project.id,
      projectId: project.id,
      changes: { receivedBy: data.receivedByName },
    });
    return handover;
  });
}

export async function addAfterSalesNote(ctx: AccessContext, input: z.input<typeof noteSchema>) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const data = parseInput(noteSchema, input);
  const project = await projectOf(ctx, data.projectId);
  return prisma.$transaction(async (tx) => {
    if (!(await tx.projectHandover.findUnique({ where: { projectId: project.id }, select: { id: true } }))) {
      throw new ValidationError("handover_missing", "Record the handover first.");
    }
    const note = await tx.afterSalesNote.create({ data: { ...data, createdById: ctx.userId } });
    await writeAudit(tx, { actorId: ctx.userId, action: "project.after_sales_note_added", entityType: "project", entityId: project.id, projectId: project.id });
    return note;
  });
}
