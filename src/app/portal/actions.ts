"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { submitMaintenanceRequest } from "@/modules/maintenance";
import { AppError, NotFoundError } from "@/server/errors";
import type { FormState } from "@/ui/form-state";

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

// The session is re-checked here; the service checks that the elevator is one
// of the caller's own, whatever the form posted.
export async function submitRequestAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("portal");
  let request;
  try {
    const day = text(formData, "preferredDate");
    const preferredDate = new Date(`${day}T00:00:00Z`);
    if (!day || Number.isNaN(preferredDate.getTime())) return { error: await say("toast.err.preferredDate") };
    const files = formData.getAll("attachments").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    request = await submitMaintenanceRequest(session.ctx, {
      elevatorId: text(formData, "elevatorId"),
      preferredDate,
      preferredTime: text(formData, "preferredTime") || undefined,
      category: text(formData, "category") as never,
      urgency: (text(formData, "urgency") || undefined) as never,
      description: text(formData, "description"),
      attachments: await Promise.all(files.map(async (file) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }))),
    });
  } catch (error) {
    if (error instanceof NotFoundError) return { error: await say("toast.err.ownElevator") };
    if (error instanceof AppError) return { error: error.message };
    throw error;
  }
  revalidatePath("/portal");
  redirect(`/portal/requests/${request.id}?submitted=1`);
}
