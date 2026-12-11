"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { reviewCompletion, saveEvidenceCategory, submitCompletion } from "@/modules/completions";
import { requireArea, requireSession } from "@/modules/identity/session";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "./admin/form-helpers";

// Final completion actions. Each one re-checks the session; who may submit or
// review is decided by the completions module.

function refresh(projectId: string) {
  for (const area of ["admin", "field"]) {
    revalidatePath(`/${area}/projects/${projectId}`);
    revalidatePath(`/${area}/projects/${projectId}/completion`);
  }
}

const files = (formData: FormData, name: string) =>
  formData.getAll(name).filter((entry): entry is File => entry instanceof File && entry.size > 0);
const read = async (file: File) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });

// Photos arrive under "photo:<category id>:<elevator id or nothing>".
export async function submitCompletionAction(
  projectId: string,
  previousSubmissionId: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();
  try {
    const completionDate = optionalDate(formData, "completionDate");
    if (!completionDate) return { error: await say("toast.err.completionDate") };

    const photos = [];
    for (const key of new Set(formData.keys())) {
      if (!key.startsWith("photo:")) continue;
      const [, categoryId, elevatorId] = key.split(":");
      for (const file of files(formData, key)) {
        photos.push({ categoryId, elevatorId: elevatorId || undefined, ...(await read(file)) });
      }
    }
    await submitCompletion(session.ctx, {
      projectId,
      completionDate,
      description: text(formData, "description"),
      technicalObservations: text(formData, "technicalObservations"),
      workConfirmed: formData.get("workConfirmed") === "on",
      photos,
      keepPhotosOf: previousSubmissionId && formData.get("keepPhotos") === "on" ? previousSubmissionId : undefined,
      documents: await Promise.all(files(formData, "documents").map(read)),
    });
  } catch (error) {
    return failure(error);
  }
  refresh(projectId);
  return { ok: await say("toast.cmpSubmitted") };
}

export async function approveCompletionAction(projectId: string, submissionId: string): Promise<FormState> {
  const session = await requireSession();
  try {
    await reviewCompletion(session.ctx, { submissionId, decision: "approved" });
  } catch (error) {
    return failure(error);
  }
  refresh(projectId);
  return { ok: await say("toast.cmpApproved") };
}

const RETURN_DECISIONS = ["rejected", "more_photos_requested", "corrections_requested"] as const;

export async function returnCompletionAction(
  projectId: string,
  submissionId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();
  try {
    const decision = RETURN_DECISIONS.find((value) => value === text(formData, "decision"));
    if (!decision) return { error: await say("toast.err.decision") };
    await reviewCompletion(session.ctx, { submissionId, decision, reason: optional(formData, "reason") });
  } catch (error) {
    return failure(error);
  }
  refresh(projectId);
  return { ok: await say("toast.cmpReturned") };
}

export async function saveCategoryAction(categoryId: string | null, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveEvidenceCategory(session.ctx, {
      id: categoryId ?? undefined,
      label: text(formData, "label"),
      description: optional(formData, "description"),
      isRequired: formData.get("isRequired") === "on",
      perElevator: formData.get("perElevator") === "on",
      // A new category starts in use; an existing one follows its checkbox.
      isActive: categoryId === null || formData.get("isActive") === "on",
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/settings/completion-evidence");
  return { ok: categoryId ? await say("toast.categorySaved") : await say("toast.categoryAdded") };
}
