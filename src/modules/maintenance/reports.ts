import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import {
  PHOTO_PHASE_KEYS,
  REPORT_DECISIONS,
  REPORT_OUTCOMES,
  REPORT_OUTCOME_KEYS,
  checkReportEdit,
  checkReportReview,
  checkReportSubmit,
  checkVisitStart,
  reviewOutcome,
  type PhotoPhase,
  type ReportOutcome,
} from "@/domain/maintenance-report";
import { parsePreferredTime } from "@/domain/maintenance-request";
import { clientBuildingScope } from "@/modules/customers";
import { registerFileAccessRule, storeFile } from "@/modules/files";
import { listActiveUserIdsWithPermission } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { leadLink, leads } from "./leads";
import { clientRecipientsOf } from "./recipients";
import { mine, nameOf, person, startOfToday, timeOf, timeValue, whenText } from "./shared";

// Carrying out a visit and validating its report (MEX-02..10). The person who
// was given the visit starts it, writes the report and sends it; someone else
// validates it. What was sent is never rewritten: a correction is a new
// version of the report, and further work is a new visit linked to this one.

const MAX_PHOTOS_PER_UPLOAD = 10;
const id = (message: string) => z.string().refine(isUuid, message);
const text = z.string().trim().max(5000).optional();
const refused = (check: { code: string; message: string }) => new ValidationError(check.code, check.message);

// ── The visit of the caller ──

const myVisitSelect = {
  id: true,
  reference: true,
  status: true,
  startedAt: true,
  endedAt: true,
  request: {
    select: { id: true, reference: true, leadId: true, customer: { select: { name: true } }, building: { select: { name: true } } },
  },
} satisfies Prisma.MaintenanceInterventionSelect;

// Not theirs: not found, whoever asks.
async function myVisit(db: Tx | typeof prisma, ctx: AccessContext, interventionId: string) {
  if (!isUuid(interventionId) || ctx.userType !== "internal" || !can(ctx, "maintenance.execute")) throw new NotFoundError();
  const visit = await db.maintenanceIntervention.findFirst({ where: { id: interventionId, ...mine(ctx) }, select: myVisitSelect });
  if (!visit) throw new NotFoundError();
  return visit;
}

const draftOf = (tx: Tx, interventionId: string) =>
  tx.maintenanceInterventionReport.findFirstOrThrow({ where: { interventionId, status: "draft" } });

// ── Starting ──

export async function startIntervention(ctx: AccessContext, interventionId: string) {
  await prisma.$transaction(async (tx) => {
    const visit = await myVisit(tx, ctx, interventionId);
    const check = checkVisitStart(visit.status);
    if (!check.ok) throw refused(check);
    const moved = await tx.maintenanceIntervention.updateMany({
      where: { id: visit.id, status: "assigned" },
      data: { status: "in_progress", startedAt: new Date() },
    });
    if (moved.count === 0) throw new ValidationError("visit_already_started", "This visit has already started.");
    // The report exists from the start, as a draft.
    await tx.maintenanceInterventionReport.create({ data: { interventionId: visit.id, versionNo: 1 } });
    await tx.maintenanceEvent.create({
      data: { requestId: visit.request.id, interventionId: visit.id, eventType: "intervention_started", actorId: ctx.userId, clientVisible: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_intervention.started",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: { reference: visit.reference },
    });
  });
}

// ── Writing the report ──

const partSchema = z.object({
  name: z.string().trim().min(1, "Name the part.").max(200),
  number: z.string().trim().max(100).optional(),
  quantity: z.number({ error: "Enter the quantity." }).positive("The quantity must be more than zero.").max(99_999),
  unit: z.string().trim().max(30).optional(),
  note: z.string().trim().max(500).optional(),
});

const reportSchema = z.object({
  interventionId: id("Unknown visit."),
  workPerformed: text,
  technicalFindings: text,
  recommendations: text,
  outcome: z.enum(REPORT_OUTCOME_KEYS, { error: "Choose the result of the visit." }).optional(),
  // When the work ended. The start is recorded when the visit is started.
  endedAt: z.date().optional(),
  parts: z.array(partSchema).max(50, "List at most 50 parts.").optional(),
});
type ReportInput = z.output<typeof reportSchema>;

// A field that is not given stays as it is; an empty one is cleared.
const given = (value: string | undefined, current: string | null) => (value === undefined ? current : value || null);

async function writeDraft(tx: Tx, interventionId: string, input: ReportInput) {
  const draft = await draftOf(tx, interventionId);
  const data = {
    workPerformed: given(input.workPerformed, draft.workPerformed),
    technicalFindings: given(input.technicalFindings, draft.technicalFindings),
    recommendations: given(input.recommendations, draft.recommendations),
    completionStatus: input.outcome ?? draft.completionStatus,
  };
  await tx.maintenanceInterventionReport.update({ where: { id: draft.id }, data });
  if (input.parts) {
    await tx.maintenancePartUsed.deleteMany({ where: { reportId: draft.id } });
    await tx.maintenancePartUsed.createMany({
      data: input.parts.map((part) => ({
        reportId: draft.id,
        partName: part.name,
        partNumber: part.number || null,
        quantity: part.quantity,
        unit: part.unit || null,
        note: part.note || null,
      })),
    });
  }
  if (input.endedAt) await tx.maintenanceIntervention.update({ where: { id: interventionId }, data: { endedAt: input.endedAt } });
  return { id: draft.id, versionNo: draft.versionNo, ...data };
}

// Saves the draft. Nothing is checked for completeness until it is sent.
export async function saveReport(ctx: AccessContext, rawInput: z.input<typeof reportSchema>) {
  const input = parseInput(reportSchema, rawInput);
  await prisma.$transaction(async (tx) => {
    const visit = await myVisit(tx, ctx, input.interventionId);
    const check = checkReportEdit(visit.status);
    if (!check.ok) throw refused(check);
    await writeDraft(tx, visit.id, input);
  });
}

const photosSchema = z.object({
  interventionId: id("Unknown visit."),
  phase: z.enum(PHOTO_PHASE_KEYS, { error: "Say when the photograph was taken." }),
  caption: z.string().trim().max(300).optional(),
});

export async function addInterventionPhotos(
  ctx: AccessContext,
  rawInput: z.input<typeof photosSchema> & { photos: { name: string; bytes: Buffer }[] },
) {
  const { photos, ...fields } = rawInput;
  const input = parseInput(photosSchema, fields);
  if (photos.length === 0) throw new ValidationError("photo_required", "Choose at least one photograph.");
  if (photos.length > MAX_PHOTOS_PER_UPLOAD) {
    throw new ValidationError("too_many_photos", `Add at most ${MAX_PHOTOS_PER_UPLOAD} photographs at a time.`);
  }
  const visit = await myVisit(prisma, ctx, input.interventionId);
  const check = checkReportEdit(visit.status);
  if (!check.ok) throw refused(check);

  const files: { id: string; mimeType: string }[] = [];
  for (const photo of photos) files.push(await storeFile(ctx, photo));
  if (files.some((file) => !file.mimeType.startsWith("image/"))) {
    throw new ValidationError("photo_not_image", "Photographs must be JPEG, PNG or WebP images.");
  }

  return prisma.$transaction(async (tx) => {
    // The visit may have been sent while the files were being stored.
    const now = await myVisit(tx, ctx, visit.id);
    const still = checkReportEdit(now.status);
    if (!still.ok) throw refused(still);
    const rows = [];
    for (const file of files) {
      rows.push(
        await tx.maintenanceInterventionPhoto.create({
          data: { interventionId: visit.id, fileId: file.id, phase: input.phase, caption: input.caption || null, uploadedById: ctx.userId },
          select: { id: true, fileId: true },
        }),
      );
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_intervention.photos_added",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: { phase: input.phase, count: files.length },
    });
    return rows;
  });
}

// A photograph can be taken back until the report that shows it is sent.
export async function removeInterventionPhoto(ctx: AccessContext, photoId: string) {
  if (!isUuid(photoId) || ctx.userType !== "internal") throw new NotFoundError();
  await prisma.$transaction(async (tx) => {
    const photo = await tx.maintenanceInterventionPhoto.findFirst({
      where: { id: photoId, intervention: mine(ctx) },
      select: { id: true, reportId: true, interventionId: true, intervention: { select: { status: true } } },
    });
    if (!photo) throw new NotFoundError();
    const check = checkReportEdit(photo.intervention.status);
    if (!check.ok) throw refused(check);
    if (photo.reportId) throw new ValidationError("photo_frozen", "This photograph belongs to a report that was sent. It stays.");
    await tx.maintenanceInterventionPhoto.delete({ where: { id: photo.id } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_intervention.photo_removed",
      entityType: "maintenance_intervention",
      entityId: photo.interventionId,
      changes: { photoId: photo.id },
    });
  });
}

// ── The client's signature ──

const signatureSchema = z.object({
  interventionId: id("Unknown visit."),
  signerName: z.string().trim().min(1, "Write the name of the person who signs.").max(200),
});

// The client signs on the technician's phone at the end of the visit. The
// drawn signature is kept as a PNG image with the draft report; signing again
// replaces it. It is optional and frozen with the report when it is sent.
export async function saveClientSignature(ctx: AccessContext, rawInput: z.input<typeof signatureSchema> & { image: Buffer }) {
  const { image, ...fields } = rawInput;
  const input = parseInput(signatureSchema, fields);
  if (image.length === 0 || image.length > 2_000_000) throw new ValidationError("signature_invalid", "The signature could not be read. Sign again.");
  const visit = await myVisit(prisma, ctx, input.interventionId);
  const check = checkReportEdit(visit.status);
  if (!check.ok) throw refused(check);
  const file = await storeFile(ctx, { name: `signature-${visit.reference}.png`, bytes: image });
  if (file.mimeType !== "image/png") throw new ValidationError("signature_invalid", "The signature could not be read. Sign again.");
  await prisma.$transaction(async (tx) => {
    const now = await myVisit(tx, ctx, visit.id);
    const still = checkReportEdit(now.status);
    if (!still.ok) throw refused(still);
    const draft = await draftOf(tx, visit.id);
    await tx.maintenanceInterventionReport.update({
      where: { id: draft.id },
      data: { signerName: input.signerName, signatureFileId: file.id, signedAt: new Date() },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_report.signed",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: { reference: visit.reference, signerName: input.signerName },
    });
  });
}

export async function clearClientSignature(ctx: AccessContext, interventionId: string) {
  await prisma.$transaction(async (tx) => {
    const visit = await myVisit(tx, ctx, interventionId);
    const check = checkReportEdit(visit.status);
    if (!check.ok) throw refused(check);
    const draft = await draftOf(tx, visit.id);
    await tx.maintenanceInterventionReport.update({ where: { id: draft.id }, data: { signerName: null, signatureFileId: null, signedAt: null } });
    await writeAudit(tx, { actorId: ctx.userId, action: "maintenance_report.signature_cleared", entityType: "maintenance_intervention", entityId: visit.id });
  });
}

// ── Sending ──

// Saves what is given, then sends the report: it is frozen with its parts and
// photographs, and the visit waits for validation (MEX-05).
export async function submitReport(ctx: AccessContext, rawInput: z.input<typeof reportSchema>) {
  const input = parseInput(reportSchema, rawInput);
  await prisma.$transaction(async (tx) => {
    const visit = await myVisit(tx, ctx, input.interventionId);
    const editable = checkReportEdit(visit.status);
    if (!editable.ok) throw refused(editable);
    const draft = await writeDraft(tx, visit.id, input);
    const check = checkReportSubmit({
      status: visit.status,
      workPerformed: draft.workPerformed,
      outcome: draft.completionStatus,
      startedAt: visit.startedAt,
      endedAt: input.endedAt ?? visit.endedAt,
      now: new Date(),
    });
    if (!check.ok) throw refused(check);

    await tx.maintenanceInterventionReport.update({
      where: { id: draft.id },
      data: { status: "pending_validation", submittedById: ctx.userId, submittedAt: new Date() },
    });
    // The photographs taken so far become part of this version.
    await tx.maintenanceInterventionPhoto.updateMany({ where: { interventionId: visit.id, reportId: null }, data: { reportId: draft.id } });
    const moved = await tx.maintenanceIntervention.updateMany({
      where: { id: visit.id, status: visit.status },
      data: { status: "pending_admin_validation" },
    });
    if (moved.count === 0) throw new ValidationError("report_closed", "The report has been sent. It can no longer be changed.");

    // The validation loop is the company's affair: not shown to the client.
    await tx.maintenanceEvent.create({
      data: {
        requestId: visit.request.id,
        interventionId: visit.id,
        eventType: "report_submitted",
        actorId: ctx.userId,
        clientVisible: false,
        payload: { version: draft.versionNo },
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_report.submitted",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: { reference: visit.reference, version: draft.versionNo, outcome: draft.completionStatus },
    });
    // The chief who leads the work approves it; without one, the administration.
    const leadId = visit.request.leadId;
    const reviewers = leadId ? [leadId] : await listActiveUserIdsWithPermission(tx, "maintenance.report.review");
    await notify(tx, {
      recipientIds: reviewers.filter((userId) => userId !== ctx.userId),
      type: "maintenance_report.submitted",
      title: `Report to validate: ${visit.reference}`,
      body: `${visit.request.customer.name}, ${visit.request.building.name}. ${REPORT_OUTCOMES[draft.completionStatus as ReportOutcome]}.`,
      linkPath: leadId ? leadLink(visit.request.id) : `/admin/maintenance/${visit.request.id}`,
    });
  });
}

// ── Validating ──

const reviewSchema = z.object({
  interventionId: id("Unknown visit."),
  decision: z.enum(REPORT_DECISIONS, { error: "Choose a decision." }),
  reason: z.string().max(2000).optional(),
  // For a follow-up visit: its appointment.
  followUpDate: z.date().optional(),
  followUpTime: z.string().optional(),
});

export async function reviewReport(ctx: AccessContext, rawInput: z.input<typeof reviewSchema>) {
  if (ctx.userType !== "internal") throw new ForbiddenError("You may not validate maintenance reports.");
  const input = parseInput(reviewSchema, rawInput);
  const followUpTime = parsePreferredTime(input.followUpTime);

  return prisma.$transaction(async (tx) => {
    const visit = await tx.maintenanceIntervention.findUnique({
      where: { id: input.interventionId },
      select: {
        id: true,
        reference: true,
        status: true,
        priority: true,
        request: { select: { id: true, reference: true, submittedById: true, leadId: true, building: { select: { name: true } } } },
        assignments: { where: { endedAt: null }, select: { assigneeId: true } },
        reports: { where: { status: "pending_validation" }, include: { parts: true } },
      },
    });
    if (!visit) throw new NotFoundError();
    // The administration, or the chief who leads the work.
    if (!can(ctx, "maintenance.report.review") && !leads(ctx, visit.request.leadId)) {
      throw new ForbiddenError("You may not validate maintenance reports.");
    }
    const report = visit.reports[0];
    const check = checkReportReview({
      status: visit.status,
      decision: input.decision,
      reason: input.reason,
      reviewerId: ctx.userId,
      submitterId: report?.submittedById ?? null,
    });
    if (!check.ok) throw refused(check);
    const outcome = reviewOutcome(input.decision);
    const reason = input.reason?.trim() || null;
    if (outcome.followUp) {
      if (!input.followUpDate) throw new ValidationError("follow_up_date_required", "Choose the date of the follow-up visit.");
      if (input.followUpDate.getTime() < startOfToday().getTime()) throw new ValidationError("appointment_past", "Choose today or a later day.");
    }

    const moved = await tx.maintenanceIntervention.updateMany({
      where: { id: visit.id, status: "pending_admin_validation" },
      data: { status: outcome.visit },
    });
    if (moved.count === 0) throw new ValidationError("nothing_to_validate", "This report has just been decided by somebody else.");

    // Further work is a new visit linked to this one (MEX-08). It is created
    // once this one is completed, so the request never has two open visits.
    let followUp: { id: string; reference: string } | null = null;
    if (outcome.followUp && input.followUpDate) {
      followUp = await tx.maintenanceIntervention.create({
        data: {
          reference: await nextReference(tx, "INT", { width: 4 }),
          requestId: visit.request.id,
          parentInterventionId: visit.id,
          scheduledDate: input.followUpDate,
          scheduledTime: timeValue(followUpTime),
          instructions: reason,
          priority: visit.priority,
          createdById: ctx.userId,
        },
        select: { id: true, reference: true },
      });
      await tx.maintenanceScheduleChange.create({
        data: {
          requestId: visit.request.id,
          interventionId: followUp.id,
          changeType: "confirmed",
          newDate: input.followUpDate,
          newTime: timeValue(followUpTime),
          actorId: ctx.userId,
        },
      });
    }

    await tx.maintenanceReportReview.create({
      data: { reportId: report.id, reviewerId: ctx.userId, decision: outcome.review, reason, followUpInterventionId: followUp?.id ?? null },
    });
    await tx.maintenanceInterventionReport.update({ where: { id: report.id }, data: { status: outcome.report } });

    const assigneeIds = visit.assignments.map((assignment) => assignment.assigneeId);
    const fieldLink = `/field/interventions/${visit.id}`;
    const portalLink = `/portal/requests/${visit.request.id}`;
    const event = (eventType: string, clientVisible: boolean, payload: Prisma.InputJsonObject = {}) =>
      tx.maintenanceEvent.create({
        data: { requestId: visit.request.id, interventionId: visit.id, eventType, actorId: ctx.userId, clientVisible, payload },
      });

    if (outcome.visit === "correction_requested") {
      // The next version starts from what this one said; this one stays as sent (MEX-09).
      await tx.maintenanceInterventionReport.create({
        data: {
          interventionId: visit.id,
          versionNo: report.versionNo + 1,
          workPerformed: report.workPerformed,
          technicalFindings: report.technicalFindings,
          recommendations: report.recommendations,
          completionStatus: report.completionStatus,
          parts: {
            create: report.parts.map((part) => ({
              partName: part.partName,
              partNumber: part.partNumber,
              quantity: part.quantity,
              unit: part.unit,
              note: part.note,
              inventoryItemId: part.inventoryItemId,
            })),
          },
        },
      });
      await event("report_returned", false, { decision: outcome.review, version: report.versionNo });
      await notify(tx, {
        recipientIds: assigneeIds,
        type: "maintenance_report.returned",
        title: `Report returned: ${visit.reference}`,
        body: reason ?? "",
        linkPath: fieldLink,
      });
    } else {
      const result = REPORT_OUTCOMES[report.completionStatus as ReportOutcome];
      await event("intervention_completed", true, { outcome: report.completionStatus });
      await notify(tx, {
        recipientIds: assigneeIds,
        type: "maintenance_report.approved",
        title: `Report approved: ${visit.reference}`,
        body: followUp ? `The visit is completed. A follow-up visit is planned: ${followUp.reference}.` : "The visit is completed.",
        linkPath: fieldLink,
      });
      if (followUp && input.followUpDate) {
        await tx.maintenanceEvent.create({
          data: {
            requestId: visit.request.id,
            interventionId: followUp.id,
            eventType: "follow_up_planned",
            actorId: ctx.userId,
            clientVisible: true,
            payload: { date: input.followUpDate.toISOString().slice(0, 10), time: followUpTime },
          },
        });
        await notify(tx, {
          recipientIds: await clientRecipientsOf(tx, visit.request.id),
          type: "maintenance_request.follow_up_planned",
          title: `Another visit is planned: ${visit.request.reference}`,
          body: `${whenText(input.followUpDate, followUpTime)}.`,
          linkPath: portalLink,
        });
      } else {
        // The last visit is validated: the request closes (MEX-07).
        const closed = await tx.maintenanceRequest.updateMany({ where: { id: visit.request.id, status: "approved" }, data: { status: "closed" } });
        if (closed.count === 0) throw new ValidationError("request_not_open", "This request is no longer open.");
        await notify(tx, {
          recipientIds: await clientRecipientsOf(tx, visit.request.id),
          type: "maintenance_request.completed",
          title: `Maintenance completed: ${visit.request.reference}`,
          body: `${visit.request.building.name}. ${result}.`,
          linkPath: portalLink,
        });
      }
    }

    await writeAudit(tx, {
      actorId: ctx.userId,
      action: outcome.visit === "completed" ? "maintenance_report.approved" : "maintenance_report.returned",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: { reference: visit.reference, version: report.versionNo, decision: outcome.review, reason, followUp: followUp?.reference ?? null },
    });
    return { followUp };
  });
}

// ── Reading ──

const PHASE_RANK: Record<string, number> = { before: 0, during: 1, after: 2 };

const reportSelect = {
  id: true,
  interventionId: true,
  versionNo: true,
  status: true,
  workPerformed: true,
  technicalFindings: true,
  recommendations: true,
  completionStatus: true,
  submittedAt: true,
  submittedBy: person,
  signerName: true,
  signatureFileId: true,
  signedAt: true,
  parts: { orderBy: { createdAt: "asc" }, select: { id: true, partName: true, partNumber: true, quantity: true, unit: true, note: true } },
  review: { select: { decision: true, reason: true, createdAt: true, reviewer: person, followUp: { select: { reference: true } } } },
} satisfies Prisma.MaintenanceInterventionReportSelect;

// Every version of the reports of some visits, oldest first, each with the
// photographs it shows: those sent with it and with the versions before it.
async function versionsOf(interventionIds: string[]) {
  if (interventionIds.length === 0) return [];
  const [reports, photos] = await Promise.all([
    prisma.maintenanceInterventionReport.findMany({
      where: { interventionId: { in: interventionIds } },
      orderBy: { versionNo: "asc" },
      select: reportSelect,
    }),
    prisma.maintenanceInterventionPhoto.findMany({
      where: { interventionId: { in: interventionIds } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        interventionId: true,
        fileId: true,
        phase: true,
        caption: true,
        clientVisible: true,
        report: { select: { versionNo: true } },
        file: { select: { originalName: true, mimeType: true } },
      },
    }),
  ]);
  const shown = photos
    .map((photo) => ({
      id: photo.id,
      interventionId: photo.interventionId,
      fileId: photo.fileId,
      name: photo.file.originalName,
      mimeType: photo.file.mimeType,
      phase: photo.phase as PhotoPhase,
      caption: photo.caption,
      clientVisible: photo.clientVisible,
      // The version that froze it; none while it belongs to a draft.
      sinceVersion: photo.report?.versionNo ?? null,
      frozen: photo.report !== null,
    }))
    .sort((a, b) => PHASE_RANK[a.phase] - PHASE_RANK[b.phase]);
  return reports.map((report) => ({
    id: report.id,
    interventionId: report.interventionId,
    versionNo: report.versionNo,
    status: report.status,
    workPerformed: report.workPerformed,
    technicalFindings: report.technicalFindings,
    recommendations: report.recommendations,
    outcome: report.completionStatus as ReportOutcome | null,
    submittedAt: report.submittedAt,
    submittedByName: nameOf(report.submittedBy),
    signature: report.signatureFileId ? { name: report.signerName!, fileId: report.signatureFileId, at: report.signedAt! } : null,
    parts: report.parts.map((part) => ({
      name: part.partName,
      number: part.partNumber,
      quantity: Number(part.quantity),
      unit: part.unit,
      note: part.note,
    })),
    photos: shown.filter(
      (photo) =>
        photo.interventionId === report.interventionId &&
        (photo.sinceVersion === null ? report.status === "draft" : photo.sinceVersion <= report.versionNo),
    ),
    review: report.review
      ? {
          decision: report.review.decision,
          reason: report.review.reason,
          at: report.review.createdAt,
          reviewerName: nameOf(report.review.reviewer),
          followUpReference: report.review.followUp?.reference ?? null,
        }
      : null,
  }));
}

// The report as the person who writes it sees it: the version in hand (the
// draft, or the last one sent), why the previous one came back, and the
// versions already sent.
export async function myReportOf(interventionId: string) {
  const versions = await versionsOf([interventionId]);
  const current = versions.at(-1) ?? null;
  const previous = current && current.status === "draft" ? versions.at(-2) : null;
  return {
    report: current ? { ...current, returned: previous?.review ? { decision: previous.review.decision, reason: previous.review.reason } : null } : null,
    photos: current?.photos ?? [],
    versions: versions.filter((version) => version.status !== "draft"),
  };
}

// The visits of a request with their reports, oldest first, for the administration.
export async function visitsWithReports(requestId: string) {
  const visits = await prisma.maintenanceIntervention.findMany({
    where: { requestId, status: { not: "cancelled" } },
    orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
    select: {
      id: true,
      reference: true,
      status: true,
      scheduledDate: true,
      scheduledTime: true,
      startedAt: true,
      endedAt: true,
      parent: { select: { reference: true } },
      assignments: { where: { endedAt: null }, select: { assignee: person } },
    },
  });
  const versions = await versionsOf(visits.map((visit) => visit.id));
  return visits.map((visit) => ({
    id: visit.id,
    reference: visit.reference,
    status: visit.status,
    scheduledDate: visit.scheduledDate,
    scheduledTime: timeOf(visit.scheduledTime),
    startedAt: visit.startedAt,
    endedAt: visit.endedAt,
    followUpOf: visit.parent?.reference ?? null,
    assigneeName: visit.assignments[0] ? nameOf(visit.assignments[0].assignee) : null,
    reports: versions.filter((version) => version.interventionId === visit.id && version.status !== "draft"),
  }));
}

// What a client reads of the completed visits of a request (MEX-07, CLP-05):
// the work done, the parts, the result, the recommendations and the
// photographs. Not the technical findings, not who did or validated the work.
export async function completedVisitsForClient(requestId: string) {
  const visits = await prisma.maintenanceIntervention.findMany({
    where: { requestId, status: "completed" },
    orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
    select: { id: true, reference: true, endedAt: true },
  });
  const versions = await versionsOf(visits.map((visit) => visit.id));
  return visits.flatMap((visit) => {
    const report = versions.find((version) => version.interventionId === visit.id && version.status === "approved");
    if (!report) return [];
    return [
      {
        reference: visit.reference,
        completedOn: visit.endedAt,
        workPerformed: report.workPerformed,
        recommendations: report.recommendations,
        outcome: report.outcome,
        signature: report.signature,
        parts: report.parts.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
        photos: report.photos
          .filter((photo) => photo.clientVisible)
          .map(({ fileId, name, mimeType, phase, caption }) => ({ fileId, name, mimeType, phase, caption })),
      },
    ];
  });
}

// Reports that wait for validation, oldest first, for people who validate.
export async function listReportsToValidate(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.report.review")) return [];
  const rows = await prisma.maintenanceInterventionReport.findMany({
    where: { status: "pending_validation", submittedById: { not: ctx.userId } },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: {
      versionNo: true,
      submittedAt: true,
      completionStatus: true,
      submittedBy: person,
      intervention: {
        select: {
          id: true,
          reference: true,
          request: { select: { id: true, reference: true, customer: { select: { name: true } }, building: { select: { name: true } } } },
        },
      },
    },
  });
  return rows.map((row) => ({
    interventionId: row.intervention.id,
    reference: row.intervention.reference,
    requestId: row.intervention.request.id,
    requestReference: row.intervention.request.reference,
    customerName: row.intervention.request.customer.name,
    buildingName: row.intervention.request.building.name,
    versionNo: row.versionNo,
    outcome: row.completionStatus as ReportOutcome,
    submittedAt: row.submittedAt,
    submittedByName: nameOf(row.submittedBy),
  }));
}

// The visits of the work a chief leads.
const ledBy = (ctx: AccessContext): Prisma.MaintenanceInterventionWhereInput[] =>
  ctx.userType === "internal" && can(ctx, "maintenance.lead") ? [{ request: { leadId: ctx.userId } }] : [];

// A photograph of a visit opens for the administration, for the person who
// carries out the visit, and, once the report is validated, for the client of
// that building when the photograph is meant for them.
registerFileAccessRule(async (ctx, fileId) => {
  const where: Prisma.MaintenanceInterventionPhotoWhereInput =
    ctx.userType === "client"
      ? {
          clientVisible: true,
          reportId: { not: null },
          intervention: { status: "completed", request: { building: clientBuildingScope(ctx) } },
        }
      : can(ctx, "maintenance.report.review") || can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review")
        ? {}
        : { intervention: { OR: [mine(ctx), ...ledBy(ctx)] } };
  const photo = await prisma.maintenanceInterventionPhoto.findFirst({ where: { fileId, ...where }, select: { id: true } });
  return photo !== null;
});

// The client's signature on a report: seen by the people who see the report,
// and by the client once the visit is completed.
registerFileAccessRule(async (ctx, fileId) => {
  const where: Prisma.MaintenanceInterventionReportWhereInput =
    ctx.userType === "client"
      ? { status: "approved", intervention: { status: "completed", request: { building: clientBuildingScope(ctx) } } }
      : can(ctx, "maintenance.report.review") || can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review")
        ? {}
        : { intervention: { OR: [mine(ctx), ...ledBy(ctx)] } };
  const report = await prisma.maintenanceInterventionReport.findFirst({ where: { signatureFileId: fileId, ...where }, select: { id: true } });
  return report !== null;
});
