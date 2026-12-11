"use server";

import type { ElevatorType } from "@/domain/elevator-types";
import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { addDocument, removeDocument } from "@/modules/documents";
import { requireArea } from "@/modules/identity/session";
import { addAfterSalesNote, addMilestone, recordHandover, removeMilestone, setMilestoneDone, updateElevatorProfile } from "@/modules/projects";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, optionalNumber, text } from "../form-helpers";

// Milestones, documents, handover and the elevator profile. Each action
// re-checks the session; the services check the permission.

export async function addMilestoneAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await addMilestone(session.ctx, { projectId, title: text(formData, "title"), dueDate: optionalDate(formData, "dueDate") });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.milestone") };
}

export async function setMilestoneDoneAction(projectId: string, milestoneId: string, done: boolean): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await setMilestoneDone(session.ctx, milestoneId, done);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return undefined;
}

export async function removeMilestoneAction(projectId: string, milestoneId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await removeMilestone(session.ctx, milestoneId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return undefined;
}

// `target` is the project or the elevator the document is filed under; `path` the page to refresh.
export async function addDocumentAction(target: { projectId?: string; elevatorId?: string }, path: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: await say("toast.err.file") };
  try {
    await addDocument(session.ctx, {
      ...target,
      title: optional(formData, "title"),
      category: text(formData, "category") as never,
      file: { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(path);
  return { ok: await say("toast.document") };
}

export async function removeDocumentAction(documentId: string, path: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await removeDocument(session.ctx, documentId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(path);
  return undefined;
}

export async function updateElevatorAction(elevatorId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await updateElevatorProfile(session.ctx, elevatorId, {
      serialNumber: optional(formData, "serialNumber"),
      // Emptied on the form clears the price; absent from the form keeps it.
      unitPrice: formData.has("unitPrice") ? String(formData.get("unitPrice") ?? "").trim() : undefined,
      // Checked against the list by the module.
      elevatorType: optional(formData, "elevatorType") as ElevatorType | undefined,
      manufacturer: optional(formData, "manufacturer"),
      model: optional(formData, "model"),
      capacityKg: optionalNumber(formData, "capacityKg"),
      capacityPassengers: optionalNumber(formData, "capacityPassengers"),
      floorsServed: optionalNumber(formData, "floorsServed"),
      speedMps: optionalNumber(formData, "speedMps"),
      installationDate: optionalDate(formData, "installationDate"),
      warrantyStart: optionalDate(formData, "warrantyStart"),
      warrantyEnd: optionalDate(formData, "warrantyEnd"),
      specifications: optional(formData, "specifications"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/elevators/${elevatorId}`);
  return { ok: await say("toast.profileSaved") };
}

export async function recordHandoverAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const handoverDate = optionalDate(formData, "handoverDate");
  if (!handoverDate) return { error: await say("toast.err.handoverDate") };
  try {
    await recordHandover(session.ctx, {
      projectId,
      handoverDate,
      receivedByName: text(formData, "receivedByName"),
      receivedByRole: optional(formData, "receivedByRole"),
      warrantyStart: optionalDate(formData, "warrantyStart"),
      warrantyEnd: optionalDate(formData, "warrantyEnd"),
      notes: optional(formData, "notes"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.handover") };
}

export async function addAfterSalesNoteAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await addAfterSalesNote(session.ctx, { projectId, body: text(formData, "body") });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.noteAdded") };
}
