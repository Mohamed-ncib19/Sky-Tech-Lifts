import { z } from "zod";
import {
  COMPLETION_DECISIONS,
  checkSubmission,
  missingEvidence,
  reviewEffect,
  type CompletionDecision,
} from "@/domain/completion";
import { detectMimeType, registerFileAccessRule, storeFile } from "@/modules/files";
import { listActiveUserIdsWithPermission } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import {
  completeProjectIn,
  enterFinalApprovalIn,
  findProjectForCompletion,
  listProjectChiefIds,
  projectScope,
  returnFromFinalApprovalIn,
} from "@/modules/projects";
import { listOpenRequiredTasks } from "@/modules/tasks";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { listActiveCategories } from "./categories";

// Final project completion (docs/ARCHITECTURE.md §5.4). The rules are the pure
// functions of src/domain/completion.ts; this file loads the facts, asks them,
// and saves the answer in one transaction. A submission is never changed after
// it is created: a correction is a new submission.

export const MAX_COMPLETION_PHOTOS = 20;
export const MAX_COMPLETION_DOCUMENTS = 5;

const id = (message: string) => z.string().refine(isUuid, message);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);
const upload = { name: z.string().min(1).max(255), bytes: z.instanceof(Buffer) };

const submitSchema = z.object({
  projectId: id("Unknown project."),
  completionDate: z.date({ error: "The completion date is required." }),
  description: z.string().trim().min(1, "Describe the completed work.").max(4000),
  technicalObservations: z.string().trim().min(1, "Write the technical observations.").max(4000),
  workConfirmed: z.boolean(),
  photos: z
    .array(
      z.object({
        categoryId: id("Unknown category."),
        elevatorId: id("Unknown elevator.").optional(),
        caption: optionalText(200),
        ...upload,
      }),
    )
    .max(MAX_COMPLETION_PHOTOS, `At most ${MAX_COMPLETION_PHOTOS} new photos in one submission.`)
    .default([]),
  // Carry over the photos of an earlier submission of the same project.
  keepPhotosOf: id("Unknown submission.").optional(),
  documents: z
    .array(z.object({ title: optionalText(200), ...upload }))
    .max(MAX_COMPLETION_DOCUMENTS, `At most ${MAX_COMPLETION_DOCUMENTS} documents in one submission.`)
    .default([]),
});
export type CompletionInput = z.input<typeof submitSchema>;

const reviewSchema = z.object({
  submissionId: id("Unknown submission."),
  decision: z.enum(COMPLETION_DECISIONS, { error: "Choose a decision." }),
  reason: optionalText(2000),
});

const DECISION_LABEL: Record<CompletionDecision, string> = {
  approved: "Approved",
  rejected: "Rejected",
  more_photos_requested: "More photos requested",
  corrections_requested: "Corrections requested",
};

async function maySubmit(ctx: AccessContext, projectId: string): Promise<boolean> {
  return can(ctx, "completion.submit") && (await listProjectChiefIds(prisma, projectId)).includes(ctx.userId);
}

// ───────────── Submit ─────────────

export async function submitCompletion(ctx: AccessContext, input: CompletionInput) {
  const data = parseInput(submitSchema, input);
  const project = await findProjectForCompletion(prisma, ctx, data.projectId);
  if (!project) throw new NotFoundError();
  if (!(await maySubmit(ctx, project.id))) {
    throw new ForbiddenError("Only the chief of this project submits its final completion.");
  }

  const [pending, openTasks, categories] = await Promise.all([
    prisma.projectCompletionSubmission.findFirst({
      where: { projectId: project.id, status: "pending_review" },
      select: { id: true },
    }),
    listOpenRequiredTasks(prisma, project.id),
    listActiveCategories(prisma),
  ]);

  let kept: { fileId: string; categoryId: string; elevatorId: string | null; caption: string | null }[] = [];
  if (data.keepPhotosOf) {
    const earlier = await prisma.projectCompletionSubmission.findFirst({
      where: { id: data.keepPhotosOf, projectId: project.id },
      select: {
        photos: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { fileId: true, categoryId: true, elevatorId: true, caption: true },
        },
      },
    });
    if (!earlier) {
      throw new ValidationError("unknown_submission", "Photos can only be kept from an earlier submission of this project.");
    }
    kept = earlier.photos;
  }

  // Everything is checked before a single file is stored.
  for (const photo of data.photos) {
    if (!categories.some((category) => category.id === photo.categoryId)) {
      throw new ValidationError("unknown_category", "A photo is filed under a category that is not in use.");
    }
    if (photo.elevatorId && !project.elevators.some((elevator) => elevator.id === photo.elevatorId)) {
      throw new ValidationError("elevator_not_of_project", "A photo names an elevator that does not belong to the project.");
    }
    if (!detectMimeType(photo.bytes)?.startsWith("image/")) {
      throw new ValidationError("photo_not_image", `"${photo.name}" is not a JPEG, PNG or WebP image.`);
    }
  }
  const required = categories.filter((category) => category.isRequired);
  const allPhotos = [...kept, ...data.photos];
  const check = checkSubmission({
    projectStatus: project.status,
    hasPendingSubmission: pending !== null,
    openRequiredTasks: openTasks.map((task) => task.title),
    photoCount: allPhotos.length,
    missing: missingEvidence(required, project.elevators, allPhotos),
    workConfirmed: data.workConfirmed,
  });
  if (!check.ok) throw new ValidationError(check.code, check.message);

  const photoFiles = await Promise.all(data.photos.map((photo) => storeFile(ctx, photo)));
  const documentFiles = await Promise.all(data.documents.map((document) => storeFile(ctx, document)));

  return prisma.$transaction(async (tx) => {
    // The project may have moved since the check above; the database decides.
    if (!(await enterFinalApprovalIn(tx, project.id))) {
      throw new ValidationError("project_not_active", "Only an active project can be submitted for final completion.");
    }
    const last = await tx.projectCompletionSubmission.aggregate({
      where: { projectId: project.id },
      _max: { submissionNo: true },
    });
    const submission = await tx.projectCompletionSubmission.create({
      data: {
        projectId: project.id,
        submissionNo: (last._max.submissionNo ?? 0) + 1,
        submittedById: ctx.userId,
        completionDate: data.completionDate,
        description: data.description,
        technicalObservations: data.technicalObservations,
        workConfirmed: data.workConfirmed,
        requiredCategoriesSnapshot: required.map(({ id: categoryId, key, label, perElevator }) => ({
          id: categoryId,
          key,
          label,
          perElevator,
        })),
      },
      select: { id: true, submissionNo: true },
    });
    const photos = [
      ...kept,
      ...data.photos.map((photo, index) => ({
        fileId: photoFiles[index].id,
        categoryId: photo.categoryId,
        elevatorId: photo.elevatorId ?? null,
        caption: photo.caption ?? null,
      })),
    ];
    await tx.projectCompletionPhoto.createMany({
      data: photos.map((photo, index) => ({ ...photo, submissionId: submission.id, sortOrder: index })),
    });
    if (data.documents.length > 0) {
      await tx.projectCompletionDocument.createMany({
        data: data.documents.map((document, index) => ({
          submissionId: submission.id,
          fileId: documentFiles[index].id,
          title: document.title ?? document.name,
        })),
      });
    }

    const reviewers = await listActiveUserIdsWithPermission(tx, "completion.review");
    await notify(tx, {
      recipientIds: reviewers.filter((userId) => userId !== ctx.userId),
      type: "completion.submitted",
      title: `Final completion to review: ${project.name}`,
      body: `${project.reference}, submission no. ${submission.submissionNo}.`,
      linkPath: `/admin/projects/${project.id}/completion`,
      entityType: "project_completion_submission",
      entityId: submission.id,
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "completion.submitted",
      entityType: "project_completion_submission",
      entityId: submission.id,
      projectId: project.id,
      changes: { projectId: project.id, submissionNo: submission.submissionNo, photos: photos.length },
    });
    return submission;
  });
}

// ───────────── Review ─────────────

export async function reviewCompletion(ctx: AccessContext, input: z.input<typeof reviewSchema>) {
  const data = parseInput(reviewSchema, input);
  if (!can(ctx, "completion.review")) throw new ForbiddenError("You may not review final completions.");

  const submission = await prisma.projectCompletionSubmission.findFirst({
    where: { id: data.submissionId, project: projectScope(ctx) },
    select: {
      id: true,
      status: true,
      submissionNo: true,
      submittedById: true,
      project: { select: { id: true, name: true, reference: true } },
    },
  });
  if (!submission) throw new NotFoundError();
  if (submission.status !== "pending_review") {
    throw new ValidationError("already_reviewed", "This submission has already been reviewed.");
  }
  // CMP-16. The database refuses it too (trigger project_completion_reviews_guard).
  if (submission.submittedById === ctx.userId) {
    throw new ValidationError("self_review", "You cannot review a completion you submitted yourself.");
  }
  const effect = reviewEffect(data.decision, data.reason);
  if (!effect.ok) throw new ValidationError(effect.code, effect.message);
  const { project } = submission;

  return prisma.$transaction(async (tx) => {
    // The review is written first: the database accepts it only while the
    // submission still waits, and only one per submission.
    await tx.projectCompletionReview.create({
      data: { submissionId: submission.id, reviewerId: ctx.userId, decision: data.decision, reason: data.reason ?? null },
    });
    const closed = await tx.projectCompletionSubmission.updateMany({
      where: { id: submission.id, status: "pending_review" },
      data: { status: effect.submissionStatus },
    });
    if (closed.count !== 1) {
      throw new ValidationError("already_reviewed", "This submission has already been reviewed.");
    }
    const moved =
      effect.projectStatus === "completed"
        ? await completeProjectIn(tx, project.id)
        : await returnFromFinalApprovalIn(tx, project.id);
    if (!moved) throw new ValidationError("project_not_pending", "This project is not waiting for final approval.");

    const approved = data.decision === "approved";
    const recipients = new Set([submission.submittedById, ...(await listProjectChiefIds(tx, project.id))]);
    recipients.delete(ctx.userId);
    await notify(tx, {
      recipientIds: [...recipients],
      type: approved ? "completion.approved" : "completion.returned",
      title: `Final completion ${approved ? "approved" : "returned"}: ${project.name}`,
      body: approved
        ? `${project.reference} is completed.${data.reason ? ` ${data.reason}` : ""}`
        : `${DECISION_LABEL[data.decision]}: ${data.reason}`,
      linkPath: `/field/projects/${project.id}/completion`,
      entityType: "project_completion_submission",
      entityId: submission.id,
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: `completion.${data.decision}`,
      entityType: "project_completion_submission",
      entityId: submission.id,
      projectId: project.id,
      changes: { projectId: project.id, submissionNo: submission.submissionNo, projectStatus: effect.projectStatus },
    });
    return { projectStatus: effect.projectStatus };
  });
}

// ───────────── Read ─────────────

const name = { select: { employeeProfile: { select: { fullName: true } } } } as const;
const fullName = (user: { employeeProfile: { fullName: string } | null } | null) =>
  user?.employeeProfile?.fullName ?? "Unknown";

// Everything about the final completion of one project: whether the caller may
// submit, what still blocks it, the categories to fill, and every submission
// with its evidence and decision, newest first.
export async function getProjectCompletion(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const project = await findProjectForCompletion(prisma, ctx, projectId);
  if (!project) throw new NotFoundError();

  const [canSubmit, categories, openTasks, submissions] = await Promise.all([
    maySubmit(ctx, project.id),
    listActiveCategories(prisma),
    listOpenRequiredTasks(prisma, project.id),
    prisma.projectCompletionSubmission.findMany({
      where: { projectId: project.id },
      orderBy: { submissionNo: "desc" },
      include: {
        submittedBy: name,
        review: { include: { reviewer: name } },
        photos: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            file: { select: { originalName: true, uploadedAt: true } },
            category: { select: { label: true } },
            elevator: { select: { reference: true } },
          },
        },
        documents: { orderBy: { createdAt: "asc" }, include: { file: { select: { originalName: true } } } },
      },
    }),
  ]);

  // What stops a submission before any photo is chosen.
  const readiness = checkSubmission({
    projectStatus: project.status,
    hasPendingSubmission: submissions.some((submission) => submission.status === "pending_review"),
    openRequiredTasks: openTasks.map((task) => task.title),
    photoCount: 1,
    missing: [],
    workConfirmed: true,
  });
  const mayReview = can(ctx, "completion.review");

  return {
    project: { id: project.id, name: project.name, reference: project.reference, status: project.status },
    elevators: project.elevators,
    canSubmit,
    blockers: readiness.ok ? [] : [readiness.message],
    openRequiredTasks: openTasks,
    categories,
    submissions: submissions.map((submission) => ({
      id: submission.id,
      submissionNo: submission.submissionNo,
      status: submission.status as "pending_review" | CompletionDecision,
      completionDate: submission.completionDate,
      description: submission.description,
      technicalObservations: submission.technicalObservations,
      submittedById: submission.submittedById,
      submittedByName: fullName(submission.submittedBy),
      submittedAt: submission.submittedAt,
      requiredCategories: (submission.requiredCategoriesSnapshot as { label: string }[]).map((category) => category.label),
      photos: submission.photos.map((photo) => ({
        id: photo.id,
        fileId: photo.fileId,
        name: photo.file.originalName,
        uploadedAt: photo.file.uploadedAt,
        categoryId: photo.categoryId,
        categoryLabel: photo.category.label,
        elevatorReference: photo.elevator?.reference ?? null,
        caption: photo.caption,
      })),
      documents: submission.documents.map((document) => ({
        fileId: document.fileId,
        title: document.title,
        name: document.file.originalName,
      })),
      review: submission.review
        ? {
            decision: submission.review.decision as CompletionDecision,
            reason: submission.review.reason,
            reviewerName: fullName(submission.review.reviewer),
            at: submission.review.createdAt,
          }
        : null,
      canReview: submission.status === "pending_review" && mayReview && submission.submittedById !== ctx.userId,
    })),
  };
}

// The submissions waiting for a decision, oldest first, for people who review.
export async function listCompletionsToReview(ctx: AccessContext) {
  if (!can(ctx, "completion.review")) return [];
  const rows = await prisma.projectCompletionSubmission.findMany({
    where: { status: "pending_review", project: projectScope(ctx) },
    orderBy: { submittedAt: "asc" },
    select: {
      id: true,
      submissionNo: true,
      submittedAt: true,
      submittedBy: name,
      project: { select: { id: true, name: true, reference: true } },
    },
  });
  return rows.map((row) => ({
    submissionId: row.id,
    submissionNo: row.submissionNo,
    submittedAt: row.submittedAt,
    submittedByName: fullName(row.submittedBy),
    projectId: row.project.id,
    projectName: row.project.name,
    projectReference: row.project.reference,
  }));
}

// A photo or document of a submission opens for whoever may see its project.
registerFileAccessRule(async (ctx, fileId) => {
  const submission = { project: projectScope(ctx) };
  const [photo, document] = await Promise.all([
    prisma.projectCompletionPhoto.findFirst({ where: { fileId, submission }, select: { id: true } }),
    prisma.projectCompletionDocument.findFirst({ where: { fileId, submission }, select: { id: true } }),
  ]);
  return photo !== null || document !== null;
});
