import { z } from "zod";
import { DOCUMENT_CATEGORY_KEYS } from "@/domain/document";
import type { Prisma } from "@/generated/prisma/client";
import { registerFileAccessRule, storeFile } from "@/modules/files";
import { findVisibleProject, getElevator, projectScope } from "@/modules/projects";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";

// Documents filed under a project or an elevator (Module I, P3-008). Who may
// open a document follows the record it is linked to: the people who see the
// project (or the elevator's project) see its documents.

function documentScope(ctx: AccessContext): Prisma.DocumentWhereInput {
  if (ctx.userType !== "internal") throw new ForbiddenError();
  const live: Prisma.DocumentWhereInput = { removedAt: null };
  if (can(ctx, "project.view_all") || can(ctx, "maintenance.view_all")) return live;
  return { ...live, OR: [{ project: projectScope(ctx) }, { elevator: { project: projectScope(ctx) } }] };
}

const addSchema = z
  .object({
    projectId: z.string().refine(isUuid, "Unknown project.").optional(),
    elevatorId: z.string().refine(isUuid, "Unknown elevator.").optional(),
    title: z.string().trim().max(200).optional(),
    category: z.enum(DOCUMENT_CATEGORY_KEYS, { error: "Choose a kind of document." }),
  })
  .refine((data) => Boolean(data.projectId) !== Boolean(data.elevatorId), { message: "A document belongs to a project or to an elevator." });

export async function addDocument(ctx: AccessContext, input: z.input<typeof addSchema> & { file: { name: string; bytes: Buffer } }) {
  if (!can(ctx, "document.upload")) throw new ForbiddenError();
  const { file, ...rest } = input;
  const data = parseInput(addSchema, rest);
  // The record it is filed under must be one the caller sees.
  if (data.projectId && !(await findVisibleProject(prisma, ctx, data.projectId))) throw new NotFoundError();
  const projectId = data.elevatorId ? (await getElevator(ctx, data.elevatorId)).projectId : (data.projectId ?? null);
  if (!file || file.bytes.length === 0) throw new ValidationError("file_required", "Choose a file.");
  const stored = await storeFile(ctx, file);
  return prisma.$transaction(async (tx) => {
    const document = await tx.document.create({
      data: {
        title: data.title || stored.originalName,
        category: data.category,
        fileId: stored.id,
        uploadedById: ctx.userId,
        projectId: data.projectId ?? null,
        elevatorId: data.elevatorId ?? null,
      },
      select: { id: true, title: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "document.added",
      entityType: "document",
      entityId: document.id,
      projectId: projectId ?? undefined,
      changes: { title: document.title, category: data.category },
    });
    return document;
  });
}

export async function listDocuments(ctx: AccessContext, target: { projectId?: string; elevatorId?: string }) {
  const id = target.projectId ?? target.elevatorId;
  if (!id || !isUuid(id)) throw new NotFoundError();
  const rows = await prisma.document.findMany({
    where: { AND: [documentScope(ctx), target.projectId ? { projectId: id } : { elevatorId: id }] },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      title: true,
      category: true,
      createdAt: true,
      uploadedById: true,
      file: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      uploadedBy: { select: { employeeProfile: { select: { fullName: true } } } },
    },
  });
  const mayRemoveAny = can(ctx, "project.create");
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    at: row.createdAt,
    fileId: row.file.id,
    fileName: row.file.originalName,
    isPdf: row.file.mimeType === "application/pdf",
    sizeKb: Math.max(1, Math.round(Number(row.file.sizeBytes) / 1024)),
    uploadedByName: row.uploadedBy.employeeProfile?.fullName ?? "Unknown",
    mayRemove: mayRemoveAny || row.uploadedById === ctx.userId,
  }));
}

// Removing hides the document; the file and the record stay for the audit trail.
export async function removeDocument(ctx: AccessContext, documentId: string) {
  if (!isUuid(documentId)) throw new NotFoundError();
  const document = await prisma.document.findFirst({
    where: { AND: [documentScope(ctx), { id: documentId }] },
    select: { id: true, title: true, uploadedById: true, projectId: true },
  });
  if (!document) throw new NotFoundError();
  if (!can(ctx, "project.create") && document.uploadedById !== ctx.userId) throw new ForbiddenError();
  await prisma.$transaction(async (tx) => {
    await tx.document.update({ where: { id: document.id }, data: { removedAt: new Date() } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "document.removed",
      entityType: "document",
      entityId: document.id,
      projectId: document.projectId ?? undefined,
      changes: { title: document.title },
    });
  });
}

// A document's file opens for whoever may see the record it is filed under.
registerFileAccessRule(async (ctx, fileId) => {
  if (ctx.userType !== "internal") return false;
  return (await prisma.document.findFirst({ where: { AND: [documentScope(ctx), { fileId }] }, select: { id: true } })) !== null;
});
