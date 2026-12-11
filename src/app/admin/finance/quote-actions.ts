"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LINE_ITEMS_MAX } from "@/domain/money";
import { say } from "@/i18n/server";
import { acceptQuote, cancelQuote, createQuote, declineQuote, invoiceFromQuote, sendInvoiceReminder, sendQuote } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "../form-helpers";

// Quotes and payment reminders. Each action re-checks the session; the
// services check the permission.

export async function createQuoteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const issueDate = optionalDate(formData, "issueDate");
  if (!issueDate) return { error: await say("quote.err.date") };
  // Lines arrive as "line.<n>.<field>"; a line without a description is left out.
  const lines = Array.from({ length: LINE_ITEMS_MAX }, (_, index) => ({
    description: text(formData, `line.${index}.description`),
    quantity: text(formData, `line.${index}.quantity`) || "1",
    unitPrice: text(formData, `line.${index}.unitPrice`),
    taxRate: text(formData, `line.${index}.taxRate`) || "0",
  })).filter((line) => line.description);
  let quote;
  try {
    quote = await createQuote(session.ctx, {
      customerId: text(formData, "customerId"),
      projectId: optional(formData, "projectId"),
      issueDate,
      validUntil: optionalDate(formData, "validUntil"),
      notes: optional(formData, "notes"),
      lines,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/finance");
  redirect(`/admin/finance/quotes/${quote.id}`);
}

const refreshed = (quoteId: string, message: string): FormState => {
  revalidatePath(`/admin/finance/quotes/${quoteId}`);
  revalidatePath("/admin/finance");
  return { ok: message };
};

export async function sendQuoteAction(quoteId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await sendQuote(session.ctx, quoteId);
  } catch (error) {
    return failure(error);
  }
  return refreshed(quoteId, await say("quote.toast.sent"));
}

export async function acceptQuoteAction(quoteId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await acceptQuote(session.ctx, quoteId, optional(formData, "note"));
  } catch (error) {
    return failure(error);
  }
  return refreshed(quoteId, await say("quote.toast.accepted"));
}

export async function declineQuoteAction(quoteId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await declineQuote(session.ctx, quoteId, optional(formData, "note"));
  } catch (error) {
    return failure(error);
  }
  return refreshed(quoteId, await say("quote.toast.declined"));
}

export async function cancelQuoteAction(quoteId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await cancelQuote(session.ctx, quoteId, text(formData, "reason"));
  } catch (error) {
    return failure(error);
  }
  return refreshed(quoteId, await say("quote.toast.cancelled"));
}

export async function invoiceFromQuoteAction(quoteId: string): Promise<FormState> {
  const session = await requireArea("admin");
  let invoice;
  try {
    invoice = await invoiceFromQuote(session.ctx, quoteId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/finance");
  redirect(`/admin/finance/invoices/${invoice.id}`);
}

export async function sendReminderAction(invoiceId: string): Promise<FormState> {
  const session = await requireArea("admin");
  let where;
  try {
    where = await sendInvoiceReminder(session.ctx, invoiceId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/finance/invoices/${invoiceId}`);
  return { ok: await say("remind.toast", { to: [where.email, where.phone ? `WhatsApp ${where.phone}` : null].filter(Boolean).join(", ") }) };
}
