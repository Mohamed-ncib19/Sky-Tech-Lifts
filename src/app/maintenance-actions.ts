"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/modules/identity/session";
import {
  addInternalNote,
  assignIntervention,
  confirmAppointment,
  decideMaintenanceRequest,
  replyToMaintenanceRequest,
  rescheduleIntervention,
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
