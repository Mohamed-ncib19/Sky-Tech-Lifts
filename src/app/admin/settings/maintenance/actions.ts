"use server";

import { revalidatePath } from "next/cache";
import { say } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { saveChiefSettings } from "@/modules/maintenance";
import type { FormState } from "@/ui/form-state";
import { failure, text } from "../../form-helpers";

const chief = (formData: FormData, name: string) => {
  const value = text(formData, name);
  return value === "none" ? "" : value;
};

// Saves the default chiefs. The service checks "maintenance.contract.manage",
// that each one is an active chief of their kind, and writes the audit record.
export async function saveChiefSettingsAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveChiefSettings(session.ctx, { maintenance: chief(formData, "maintenance"), repair: chief(formData, "repair") });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/settings/maintenance");
  return { ok: await say("ui.saved") };
}
