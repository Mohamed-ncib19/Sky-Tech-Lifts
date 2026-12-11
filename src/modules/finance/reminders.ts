import { fromMillis, reminderDue, toMillis, type ReminderKind } from "@/domain/money";
import { translate } from "@/i18n/dictionaries";
import { getBillingContact } from "@/modules/customers";
import { emailDeliveryOn, queueDirectMessage, whatsappDeliveryOn } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { getCompanyProfile } from "@/server/company";
import { prisma, type Tx } from "@/server/db";
import { NotFoundError, ValidationError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { assertManages, assertViews, today } from "./finance";

// Payment reminders to customers (by email and WhatsApp). Every day the job
// loop reminds the customer of each issued invoice that is not paid: three
// days before its due date, the day after, then 15 and 30 days after. Each
// reminder is sent once (the database refuses a second one of the same kind).
// Someone with "finance.manage" can also send one by hand at any time.

const LOCK = 7_216_011;
const DAY = 86_400_000;
const day = (date: Date) => date.toISOString().slice(0, 10);

type InvoiceToRemind = { id: string; reference: string; customerId: string; total: string; paid: string; dueDate: Date | null; currency: string };

// The message, in the language chosen for customers in the company profile.
async function reminderMessage(invoice: InvoiceToRemind, kind: ReminderKind, contactName: string | null) {
  const company = await getCompanyProfile();
  const locale = company.customerLanguage;
  const owed = `${fromMillis(toMillis(invoice.total) - toMillis(invoice.paid))} ${invoice.currency}`;
  const vars = { reference: invoice.reference, owed, due: invoice.dueDate ? day(invoice.dueDate) : "-", company: company.name };
  const lead = kind === "due_soon" ? "remind.dueSoon" : kind === "manual" ? "remind.manual" : "remind.overdue";
  const body = [
    contactName ? translate(locale, "remind.hello", { name: contactName }) : translate(locale, "remind.helloAll"),
    translate(locale, lead, vars),
    company.rib ? translate(locale, "remind.rib", { rib: company.rib }) : null,
    translate(locale, "remind.ignore"),
    [company.name, company.phone, company.email].filter(Boolean).join(" · "),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject: translate(locale, "remind.subject", vars), body };
}

// Writes the reminder and queues its messages. Answers null when there is
// nowhere to send it (no channel configured, or no email or phone known).
async function remind(tx: Tx, invoice: InvoiceToRemind, kind: ReminderKind, sentById: string | null) {
  const contact = await getBillingContact(invoice.customerId);
  if (!contact) return null;
  const message = await reminderMessage(invoice, kind, contact.contactName);
  const where = await queueDirectMessage(tx, { email: contact.email, phone: contact.phone, ...message });
  if (!where.email && !where.phone) return null;
  await tx.invoiceReminder.create({ data: { invoiceId: invoice.id, kind, toEmail: where.email, toPhone: where.phone, sentById } });
  await writeAudit(tx, {
    actorId: sentById,
    action: "invoice.reminded",
    entityType: "invoice",
    entityId: invoice.id,
    changes: { reference: invoice.reference, kind, email: where.email, whatsapp: where.phone },
  });
  return where;
}

const owedInvoicesSql = (tx: Tx, from: Date, to: Date, invoiceId: string | null) => tx.$queryRaw<
  { id: string; reference: string; customer_id: string; total: string; paid: string; due_date: Date | null; currency: string; kinds: string[] }[]
>`
  SELECT i."id", i."reference", i."customer_id", i."total"::text AS "total", i."due_date", i."currency",
         COALESCE((SELECT sum(p."amount") FROM "payments" p WHERE p."invoice_id" = i."id"), 0)::text AS "paid",
         COALESCE((SELECT array_agg(r."kind") FROM "invoice_reminders" r WHERE r."invoice_id" = i."id"), '{}') AS "kinds"
  FROM "invoices" i
  WHERE i."status" = 'issued'
    AND (${invoiceId}::uuid IS NULL OR i."id" = ${invoiceId}::uuid)
    AND (${invoiceId}::uuid IS NOT NULL OR (i."due_date" >= ${from} AND i."due_date" <= ${to}))
    AND i."total" > COALESCE((SELECT sum(p."amount") FROM "payments" p WHERE p."invoice_id" = i."id"), 0)`;

const asInvoice = (row: Awaited<ReturnType<typeof owedInvoicesSql>>[number]): InvoiceToRemind => ({
  id: row.id,
  reference: row.reference,
  customerId: row.customer_id,
  total: row.total,
  paid: row.paid,
  dueDate: row.due_date,
  currency: row.currency,
});

// The daily job. Safe to run again and from several copies at once.
export async function sendPaymentReminders(now: Date = today()): Promise<{ sent: number }> {
  if (!emailDeliveryOn() && !whatsappDeliveryOn()) return { sent: 0 };
  return prisma.$transaction(
    async (tx) => {
      const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK}) AS locked`;
      if (!locked) return { sent: 0 };
      // Invoices due from 3 days ahead to 40 days ago: the window of every step.
      const rows = await owedInvoicesSql(tx, new Date(now.getTime() - 40 * DAY), new Date(now.getTime() + 3 * DAY), null);
      let sent = 0;
      for (const row of rows) {
        const kind = row.due_date ? reminderDue(row.due_date, now, row.kinds) : null;
        if (kind && (await remind(tx, asInvoice(row), kind, null))) sent += 1;
      }
      return { sent };
    },
    { timeout: 60_000 },
  );
}

// A reminder sent by hand from the invoice page.
export async function sendInvoiceReminder(ctx: AccessContext, invoiceId: string) {
  assertManages(ctx);
  if (!isUuid(invoiceId)) throw new NotFoundError();
  if (!emailDeliveryOn() && !whatsappDeliveryOn()) {
    throw new ValidationError("no_channel", "Neither email nor WhatsApp is set up on the server, so no reminder can be sent.");
  }
  return prisma.$transaction(async (tx) => {
    const [row] = await owedInvoicesSql(tx, today(), today(), invoiceId);
    if (!row) throw new ValidationError("invoice_state", "Only an issued invoice that is not fully paid can be reminded.");
    const where = await remind(tx, asInvoice(row), "manual", ctx.userId);
    if (!where) throw new ValidationError("no_contact", "This customer has no email address or phone number to write to.");
    return where;
  });
}

export async function listInvoiceReminders(ctx: AccessContext, invoiceId: string) {
  assertViews(ctx);
  if (!isUuid(invoiceId)) return [];
  return prisma.invoiceReminder.findMany({
    where: { invoiceId },
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, toEmail: true, toPhone: true, createdAt: true, sentBy: { select: { email: true, employeeProfile: { select: { fullName: true } } } } },
  });
}
