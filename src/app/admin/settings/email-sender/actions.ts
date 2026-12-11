"use server";

import { revalidatePath } from "next/cache";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { saveEmailSenderSettings } from "@/modules/notifications";
import type { FormState } from "@/ui/form-state";
import { failure, text } from "../../form-helpers";

// Saves the stored mail server settings. The service checks the permission
// (system.settings.manage) and writes the audit record.
export async function saveEmailSenderAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await saveEmailSenderSettings(session.ctx, {
      smtpHost: text(formData, "smtpHost"),
      smtpPort: text(formData, "smtpPort"),
      smtpUser: text(formData, "smtpUser"),
      smtpPass: String(formData.get("smtpPass") ?? ""),
      mailFrom: text(formData, "mailFrom"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/settings/email-sender");
  const { t } = await getTranslator();
  return { ok: t("ui.saved") };
}
