"use server";

import { headers } from "next/headers";
import { say } from "@/i18n/server";
import { submitQuoteRequest } from "@/modules/website";
import { allowAttempt, clientAddress } from "@/server/rate-limit";
import type { FormState } from "@/ui/form-state";
import { failure, optional, text } from "../admin/form-helpers";

// The quote form of the public website: open to anyone, so limited per
// address, with a field hidden from people that only robots fill in.
export async function sendQuoteRequestAction(_previous: FormState, formData: FormData): Promise<FormState> {
  if (optional(formData, "company")) return { ok: await say("site.form.sent") };
  if (!allowAttempt(`quote:${clientAddress(await headers())}`, 5, 15 * 60_000)) return { error: await say("site.form.tooMany") };
  try {
    await submitQuoteRequest({
      name: text(formData, "name"),
      email: text(formData, "email"),
      service: text(formData, "service") as never,
      floors: optional(formData, "floors"),
      notes: optional(formData, "notes"),
    });
  } catch (error) {
    return failure(error);
  }
  return { ok: await say("site.form.sent") };
}
