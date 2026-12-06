"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/modules/identity/session";
import {
  addInternalNote,
  addInterventionPhotos,
  assignIntervention,
  confirmAppointment,
  decideMaintenanceRequest,
  getMyIntervention,
  removeInterventionPhoto,
  replyToMaintenanceRequest,
  rescheduleIntervention,
  reviewReport,
  saveReport,
  startIntervention,
  submitReport,
} from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import type { FormState } from "@/ui/form-state";

// Actions on a maintenance request. Each one re-checks the session and the
// area; the services check the permission and the client's scope.

const reason = (formData: FormData) => String(formData.get("reason") ?? "").trim();

function failure(error: unknown): FormState {
  if (error instanceof AppError) return { error: error.message };
  throw error;
}

function refresh(requestId: string) {
  revalidatePath(`/admin/maintenance/${requestId}`);
  revalidatePath(`/portal/requests/${requestId}`);
  revalidatePath("/admin");
  revalidatePath("/field");
}

export async function approveRequestAction(requestId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "approve" });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: "Request approved. The client has been told." };
}

export async function rejectRequestAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "reject", text: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: "Request rejected. The client has been told why." };
}

export async function askClientAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await decideMaintenanceRequest(session.ctx, { requestId, decision: "request_info", text: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: "Question sent to the client." };
}

export async function addRequestNoteAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await addInternalNote(session.ctx, { requestId, body: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: "Note saved." };
}

export async function replyToRequestAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("portal");
  try {
    await replyToMaintenanceRequest(session.ctx, { requestId, body: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  return { ok: "Answer sent. We continue the review." };
}

// ── The visit: appointment, assignment, new date ──

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const dayOf = (formData: FormData, name: string) => {
  const value = field(formData, name);
  const date = new Date(`${value}T00:00:00Z`);
  return value && !Number.isNaN(date.getTime()) ? date : null;
};

export async function confirmAppointmentAction(requestId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const date = dayOf(formData, "date");
  if (!date) return { error: "Choose the appointment date." };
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
  return { ok: assigneeId ? "Appointment confirmed and visit assigned. Both have been told." : "Appointment confirmed. The client has been told." };
}

export async function assignVisitAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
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
  return { ok: "Visit assigned. The person has been notified." };
}

export async function rescheduleVisitAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const date = dayOf(formData, "date");
  if (!date) return { error: "Choose the new date." };
  try {
    await rescheduleIntervention(session.ctx, { interventionId, date, time: field(formData, "time") || undefined, reason: field(formData, "reason") });
  } catch (error) {
    return failure(error);
  }
  refresh(requestId);
  revalidatePath(`/field/interventions/${interventionId}`);
  return { ok: "Appointment moved. The client and the assigned person have been told." };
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
  return { ok: "Visit started." };
}

// Saves the draft, or saves and sends it, depending on the button that was pressed.
export async function reportAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const send = field(formData, "intent") === "send";
  const typedEnd = field(formData, "endedTime");
  const end = new Date(field(formData, "endedAt"));
  if (typedEnd && Number.isNaN(end.getTime())) return { error: "The end time must look like 16:45." };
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
  return { ok: send ? "Report sent. The office has been told." : "Draft saved." };
}

export async function addPartAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("field");
  const quantity = Number(field(formData, "quantity").replace(",", "."));
  if (!Number.isFinite(quantity)) return { error: "Enter the quantity as a number." };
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
  return { ok: "Part added." };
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
  return { ok: "Part removed." };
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
  return { ok: files.length === 1 ? "Photograph added." : `${files.length} photographs added.` };
}

export async function removeVisitPhotoAction(requestId: string, interventionId: string, photoId: string): Promise<FormState> {
  const session = await requireArea("field");
  try {
    await removeInterventionPhoto(session.ctx, photoId);
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: "Photograph removed." };
}

// ── Validating the report (administration) ──

export async function approveReportAction(requestId: string, interventionId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await reviewReport(session.ctx, { interventionId, decision: "approve" });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: "Report approved. The client has been told." };
}

export async function returnReportAction(
  requestId: string,
  interventionId: string,
  decision: "reject" | "request_info",
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await reviewReport(session.ctx, { interventionId, decision, reason: reason(formData) });
  } catch (error) {
    return failure(error);
  }
  refreshVisit(requestId, interventionId);
  return { ok: "Report returned. The person who did the work has been told." };
}

export async function followUpAction(requestId: string, interventionId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const followUpDate = dayOf(formData, "followUpDate");
  if (!followUpDate) return { error: "Choose the date of the follow-up visit." };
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
  return { ok: "Report approved and follow-up visit planned. The client has been told the new date." };
}
