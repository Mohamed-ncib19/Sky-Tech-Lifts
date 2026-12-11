"use server";

import { LINE_ITEMS_MAX } from "@/domain/money";
import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cancelInvoice, createInvoice, issueInvoice, markExpensePaid, recordExpense, recordPayment } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "../form-helpers";

// Invoices, payments and expenses. Each action re-checks the session; the
// services check the permission.


export async function createInvoiceAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const issueDate = optionalDate(formData, "issueDate");
  if (!issueDate) return { error: await say("toast.err.invoiceDate") };
  // Lines arrive as "line.<n>.<field>"; a line without a description is left out.
  const lines = Array.from({ length: LINE_ITEMS_MAX }, (_, index) => ({
    description: text(formData, `line.${index}.description`),
    quantity: text(formData, `line.${index}.quantity`) || "1",
    unitPrice: text(formData, `line.${index}.unitPrice`),
    taxRate: text(formData, `line.${index}.taxRate`) || "0",
  })).filter((line) => line.description);
  let invoice;
  try {
    invoice = await createInvoice(session.ctx, {
      customerId: text(formData, "customerId"),
      projectId: optional(formData, "projectId"),
      issueDate,
      dueDate: optionalDate(formData, "dueDate"),
      notes: optional(formData, "notes"),
      lines,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/finance");
  redirect(`/admin/finance/invoices/${invoice.id}`);
}

const refreshed = (invoiceId: string, message: string): FormState => {
  revalidatePath(`/admin/finance/invoices/${invoiceId}`);
  revalidatePath("/admin/finance");
  revalidatePath("/admin");
  return { ok: message };
};

export async function issueInvoiceAction(invoiceId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await issueInvoice(session.ctx, invoiceId);
  } catch (error) {
    return failure(error);
  }
  return refreshed(invoiceId, await say("toast.invoiceIssued"));
}

export async function cancelInvoiceAction(invoiceId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await cancelInvoice(session.ctx, invoiceId, text(formData, "reason"));
  } catch (error) {
    return failure(error);
  }
  return refreshed(invoiceId, await say("toast.invoiceCancelled"));
}

export async function recordPaymentAction(invoiceId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const paidOn = optionalDate(formData, "paidOn");
  if (!paidOn) return { error: await say("toast.err.paymentDate") };
  try {
    await recordPayment(session.ctx, {
      invoiceId,
      paidOn,
      amount: text(formData, "amount"),
      method: text(formData, "method") as never,
      reference: optional(formData, "reference"),
      note: optional(formData, "note"),
    });
  } catch (error) {
    return failure(error);
  }
  return refreshed(invoiceId, await say("toast.payment"));
}

export async function recordExpenseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const expenseDate = optionalDate(formData, "expenseDate");
  if (!expenseDate) return { error: await say("toast.err.expenseDate") };
  try {
    await recordExpense(session.ctx, {
      supplierId: optional(formData, "supplierId"),
      documentNumber: optional(formData, "documentNumber"),
      projectId: optional(formData, "projectId"),
      category: text(formData, "category") as never,
      description: text(formData, "description"),
      amount: text(formData, "amount"),
      expenseDate,
      dueDate: optionalDate(formData, "dueDate"),
      paid: formData.get("paid") === "on",
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/finance");
  return { ok: await say("toast.expense") };
}

export async function markExpensePaidAction(expenseId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await markExpensePaid(session.ctx, expenseId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/finance");
  return undefined;
}
