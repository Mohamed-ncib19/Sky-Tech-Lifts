"use server";

import { revalidatePath } from "next/cache";
import { requireArea } from "@/modules/identity/session";
import { addInternalNote, decideMaintenanceRequest, replyToMaintenanceRequest } from "@/modules/maintenance";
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
