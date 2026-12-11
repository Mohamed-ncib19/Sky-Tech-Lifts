"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { requireArea, requireSession } from "@/modules/identity/session";
import {
  addInternalNote,
  addInterventionPhotos,
  assignIntervention,
  clearClientSignature,
  confirmAppointment,
  decideMaintenanceRequest,
  getMyIntervention,
  removeInterventionPhoto,
  replyToMaintenanceRequest,
  rescheduleIntervention,
  reviewReport,
  saveClientSignature,
  saveReport,
  setRequestLead,
  startIntervention,
  submitReport,
} from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import type { FormState } from "@/ui/form-state";

// Actions on a maintenance request. Each one re-checks the session and the
// area; the services check the permission and the client's scope. The steps
// a chief takes on the work given to them (date, technician, report) are
// open to both the administration and the field: the service decides who
// may take them.

const reason = (formData: FormData) => String(formData.get("reason") ?? "").trim();

function failure(error: unknown): FormState {
  if (error instanceof AppError) return { error: error.message };
  throw error;
}

function refresh(requestId: string) {
  revalidatePath(`/admin/maintenance/${requestId}`);
  revalidatePath(`/portal/requests/${requestId}`);
  revalidatePath(`/field/maintenance/${requestId}`);
  revalidatePath("/field/maintenance");
  revalidatePath("/admin");
  revalidatePath("/field");
}

// "none" in the chief picker: no chief, the administration plans the work.
const chiefOf = (formData: FormData) => {
  const value = String(formData.get("leadId") ?? "").trim();
  return value === "none" ? "" : value;
};

// Approves the request and gives the work to the chief chosen.
export async function approveRequestAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "approve", leadId: chiefOf(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.reqApproved") };
}

// Gives the approved request to another chief, or takes it back.
export async function setRequestLeadAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await setRequestLead(session.ctx, { requestId, leadId: chiefOf(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("chief.saved") };
}

export async function rejectRequestAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "reject", text: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.reqRejected") };
}

export async function askClientAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "request_info", text: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.questionSent") };
}

export async function addRequestNoteAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await addInternalNote(session.ctx, { requestId, body: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.noteSaved") };
}

export async function replyToRequestAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("portal");
  try {
    await replyToMaintenanceRequest(session.ctx, { requestId, body: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.answerSent") };
}

// ── The visit: appointment, assignment, new date ──

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const dayOf = (formData: FormData, name: string) => {
  const value = field(formData, name);
  const date = new Date(`${value}T00:00:00Z`);
  return value && !Number.isNaN(date.getTime()) ? date : null;
};

export async function confirmAppointmentAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const date = dayOf(formData, "date");
  if (!date) return { error: await say("toast.err.apptDate") };
  const assigneeId = field(formData, "assigneeId") || undefined;
  try {
    await confirmAppointment(session.ctx, {
      requestId,
      date,
      time: field(formData, "time") || undefined,
      priority: (field(formData, "priority") || undefined) as never,
      instructions: field(formData, "instructions") || undefined,
      internalNotes: field(formData, "internalNotes") || undefined,
      assigneeId,
    });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: assigneeId ? await say("toast.apptAssigned") : await say("toast.apptConfirmed") };
}

export async function assignVisitAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  try {
    await assignIntervention(session.ctx, {
      interventionId,
      assigneeId: field(formData, "assigneeId"),
      internalNotes: field(formData, "internalNotes") || undefined,
    });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: await say("toast.visitAssigned") };
}

export async function rescheduleVisitAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const date = dayOf(formData, "date");
  if (!date) return { error: await say("toast.err.newDate") };
  try {
    await rescheduleIntervention(session.ctx, { interventionId, date, time: field(formData, "time") || undefined, reason: field(formData, "reason") });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  revalidatePath(`/field/interventions/${interventionId}`);
  return { ok: await say("toast.apptMoved") };
}

// ── Carrying out the visit (field area) ──

function refreshVisit(requestId: string, interventionId: string) {
  refresh(requestId);
  revalidatePath(`/field/interventions/${interventionId}`);
}

export async function startVisitAction(requestId: string, interventionId: string): Promise<FormState> {
  const session = await requireArea("field");
  try {
    await startIntervention(session.ctx, interventionId);
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.visitStarted") };
}

// Saves the draft, or saves and sends it, depending on the button that was pressed.
export async function reportAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const send = field(formData, "intent") === "send";
  const typedEnd = field(formData, "endedTime");
  const end = new Date(field(formData, "endedAt"));
  if (typedEnd && Number.isNaN(end.getTime())) return { error: await say("toast.err.endTime") };
  const input = {
    interventionId,
    workPerformed: field(formData, "workPerformed"),
    technicalFindings: field(formData, "technicalFindings"),
    recommendations: field(formData, "recommendations"),
    outcome: (field(formData, "outcome") || undefined) as never,
    endedAt: typedEnd ? end : undefined,
  };
  try {
    if (!send) {
      await saveReport(session.ctx, input);
    } else {
      // No time typed: the end already saved, or now.
      const saved = input.endedAt ? null : (await getMyIntervention(session.ctx, interventionId)).endedAt;
      await submitReport(session.ctx, { ...input, endedAt: input.endedAt ?? saved ?? new Date() });
    }
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: send ? await say("toast.reportSent") : await say("toast.draftSaved") };
}

export async function addPartAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const quantity = Number(field(formData, "quantity").replace(",", "."));
  if (!Number.isFinite(quantity)) return { error: await say("toast.err.quantity") };
  try {
    const current = (await getMyIntervention(session.ctx, interventionId)).report?.parts ?? [];
    await saveReport(session.ctx, {
      interventionId,
      parts: [
        ...current.map((part) => ({ ...part, number: part.number ?? undefined, unit: part.unit ?? undefined, note: part.note ?? undefined })),
        { name: field(formData, "name"), number: field(formData, "number") || undefined, quantity, unit: field(formData, "unit") || undefined },
      ],
    });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.partAdded") };
}

export async function removePartAction(requestId: string, interventionId: string, index: number): Promise<FormState> {
  const session = await requireArea("field");
  try {
    const current = (await getMyIntervention(session.ctx, interventionId)).report?.parts ?? [];
    await saveReport(session.ctx, {
      interventionId,
      parts: current
        .filter((_, position) => position !== index)
        .map((part) => ({ ...part, number: part.number ?? undefined, unit: part.unit ?? undefined, note: part.note ?? undefined })),
    });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.partRemoved") };
}

export async function addVisitPhotosAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const files = formData.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  try {
    await addInterventionPhotos(session.ctx, {
      interventionId,
      phase: field(formData, "phase") as never,
      photos: await Promise.all(files.map(async (file) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }))),
    });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: files.length === 1 ? await say("toast.photoAdded") : await say("toast.photosAdded", { count: files.length }) };
}

export async function removeVisitPhotoAction(requestId: string, interventionId: string, photoId: string): Promise<FormState> {
  const session = await requireArea("field");
  try {
    await removeInterventionPhoto(session.ctx, photoId);
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.photoRemoved") };
}

// ── Validating the report (administration) ──

export async function approveReportAction(requestId: string, interventionId: string): Promise<FormState> {
  const session = await requireSession();
  try {
    await reviewReport(session.ctx, { interventionId, decision: "approve" });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.reportApproved") };
}

export async function returnReportAction(
  requestId: string,
  interventionId: string,
  decision: "reject" | "request_info",
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();
  try {
    await reviewReport(session.ctx, { interventionId, decision, reason: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.reportReturned") };
}

export async function followUpAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  const followUpDate = dayOf(formData, "followUpDate");
  if (!followUpDate) return { error: await say("toast.err.followUpDate") };
  try {
    await reviewReport(session.ctx, {
      interventionId,
      decision: "approve_with_follow_up",
      reason: reason(formData),
      followUpDate,
      followUpTime: field(formData, "followUpTime") || undefined,
    });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("toast.followUp") };
}

// The client's signature, drawn on the technician's phone (a PNG image).
export async function signVisitAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const image = formData.get("signature");
  if (!(image instanceof File) || image.size === 0) return { error: await say("sign.err.empty") };
  try {
    await saveClientSignature(session.ctx, { interventionId, signerName: field(formData, "signerName"), image: Buffer.from(await image.arrayBuffer()) });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("sign.saved") };
}

export async function clearSignatureAction(requestId: string, interventionId: string): Promise<FormState> {
  const session = await requireArea("field");
  try {
    await clearClientSignature(session.ctx, interventionId);
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: await say("sign.cleared") };
}
