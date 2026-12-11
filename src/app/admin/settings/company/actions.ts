"use server";

import { revalidatePath } from "next/cache";
import { say } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { saveCompanyProfile } from "@/server/company";
import type { FormState } from "@/ui/form-state";
import { failure, optional, text } from "../../form-helpers";

// Saves the company's details. The service checks "system.settings.manage"
// and writes the audit record.
export async function saveCompanyAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveCompanyProfile(session.ctx, {
      name: text(formData, "name"),
      address: optional(formData, "address"),
      city: optional(formData, "city"),
      phone: optional(formData, "phone"),
      email: optional(formData, "email"),
      website: optional(formData, "website"),
      taxId: optional(formData, "taxId"),
      registry: optional(formData, "registry"),
      bank: optional(formData, "bank"),
      rib: optional(formData, "rib"),
      customerLanguage: text(formData, "customerLanguage") === "en" ? "en" : "fr",
      quoteTerms: optional(formData, "quoteTerms"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/settings/company");
  return { ok: await say("ui.saved") };
}
