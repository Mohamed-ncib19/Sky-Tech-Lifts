import { z } from "zod";
import { computeInvoice, quoteState } from "@/domain/money";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { assertManages, assertViews, id, insertInvoice, lineItemsSchema, text, today } from "./finance";

// Quotes (devis). A quote is written as a draft, marked as sent once the
// customer has it, then accepted or declined. An accepted quote can become a
// draft invoice with the same lines, once. Nothing here changes how invoices
// work: the invoice made from a quote is an ordinary draft invoice.
// Same rights as invoices: "finance.view" to read, "finance.manage" to change.

const quoteSchema = z
  .object({
    customerId: id("Choose a customer."),
    projectId: id("Unknown project.").optional(),
    issueDate: z.date({ error: "Choose the date of the quote." }),
    validUntil: z.date().optional(),
    notes: text(2000),
    lines: lineItemsSchema,
  })
  .refine((data) => !data.validUntil || data.validUntil >= data.issueDate, { message: "The quote cannot expire before its date." });
export type QuoteInput = z.input<typeof quoteSchema>;

export async function createQuote(ctx: AccessContext, input: QuoteInput) {
  assertManages(ctx);
  const data = parseInput(quoteSchema, input);
  const totals = computeInvoice(data.lines);
  return prisma.$transaction(async (tx) => {
    const reference = await nextReference(tx, "DEV", { width: 4 });
    let quote;
    try {
      quote = await tx.quote.create({
        data: {
          reference,
          issueDate: data.issueDate,
          validUntil: data.validUntil,
          notes: data.notes,
          subtotal: totals.subtotal,
          taxTotal: totals.taxTotal,
          total: totals.total,
          createdBy: { connect: { id: ctx.userId } },
          customer: { connect: { id: data.customerId } },
          // A project of another customer is not found.
          ...(data.projectId ? { project: { connect: { id: data.projectId, customerId: data.customerId } } } : {}),
          lines: { create: data.lines.map((line, index) => ({ ...line, position: index + 1, lineTotal: totals.lines[index].lineTotal })) },
        },
        select: { id: true, reference: true },
      });
    } catch {
      throw new ValidationError("quote_invalid", "The customer was not found, or the project is not one of this customer.");
    }
    await writeAudit(tx, { actorId: ctx.userId, action: "quote.created", entityType: "quote", entityId: quote.id, changes: { reference, total: totals.total } });
    return quote;
  });
}

// Moves a quote from one of the states `from` to `to`, under a row lock.
async function moveQuote(ctx: AccessContext, quoteId: string, from: string[], data: { status: string; decisionNote?: string | null }, action: string) {
  assertManages(ctx);
  if (!isUuid(quoteId)) throw new NotFoundError();
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "quotes" WHERE "id" = ${quoteId}::uuid FOR UPDATE`;
    const quote = await tx.quote.findUnique({ where: { id: quoteId }, select: { status: true, reference: true } });
    if (!quote) throw new NotFoundError();
    if (!from.includes(quote.status)) throw new ValidationError("quote_state", "This quote is no longer in a state that allows it.");
    const now = new Date();
    await tx.quote.update({
      where: { id: quoteId },
      data: {
        ...data,
        ...(data.status === "sent" ? { sentAt: now } : {}),
        ...(data.status === "accepted" || data.status === "declined" ? { decidedAt: now } : {}),
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action,
      entityType: "quote",
      entityId: quoteId,
      changes: { reference: quote.reference, ...(data.decisionNote ? { note: data.decisionNote } : {}) },
    });
  });
}

const note = (value: string | undefined) => value?.trim().slice(0, 500) || null;

// The customer has the quote (printed, emailed, handed over).
export const sendQuote = (ctx: AccessContext, quoteId: string) => moveQuote(ctx, quoteId, ["draft"], { status: "sent" }, "quote.sent");

// The customer's answer. A draft can be answered too: some quotes are agreed on the spot.
export const acceptQuote = (ctx: AccessContext, quoteId: string, decisionNote?: string) =>
  moveQuote(ctx, quoteId, ["draft", "sent"], { status: "accepted", decisionNote: note(decisionNote) }, "quote.accepted");

export const declineQuote = (ctx: AccessContext, quoteId: string, decisionNote?: string) =>
  moveQuote(ctx, quoteId, ["draft", "sent"], { status: "declined", decisionNote: note(decisionNote) }, "quote.declined");

export async function cancelQuote(ctx: AccessContext, quoteId: string, reason: string) {
  const decisionNote = note(reason);
  if (!decisionNote) throw new ValidationError("reason_required", "Say why the quote is cancelled.");
  await moveQuote(ctx, quoteId, ["draft", "sent"], { status: "cancelled", decisionNote }, "quote.cancelled");
}

// An accepted quote becomes a draft invoice dated today, with the same
// customer, project, lines and notes. Once: the quote then points to it.
export async function invoiceFromQuote(ctx: AccessContext, quoteId: string) {
  assertManages(ctx);
  if (!isUuid(quoteId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "quotes" WHERE "id" = ${quoteId}::uuid FOR UPDATE`;
    const quote = await tx.quote.findUnique({
      where: { id: quoteId },
      select: {
        status: true,
        reference: true,
        invoiceId: true,
        customerId: true,
        projectId: true,
        notes: true,
        lines: { orderBy: { position: "asc" }, select: { description: true, quantity: true, unitPrice: true, taxRate: true } },
      },
    });
    if (!quote) throw new NotFoundError();
    if (quote.status !== "accepted") throw new ValidationError("quote_state", "Only an accepted quote becomes an invoice.");
    if (quote.invoiceId) throw new ValidationError("quote_invoiced", "This quote already has its invoice.");
    const invoice = await insertInvoice(tx, ctx, {
      customerId: quote.customerId,
      projectId: quote.projectId ?? undefined,
      issueDate: today(),
      dueDate: undefined,
      notes: [quote.notes, `${quote.reference}`].filter(Boolean).join("\n") || null,
      lines: quote.lines.map((line) => ({
        description: line.description,
        quantity: line.quantity.toFixed(3),
        unitPrice: line.unitPrice.toFixed(3),
        taxRate: line.taxRate.toFixed(2),
      })),
    });
    await tx.quote.update({ where: { id: quoteId }, data: { invoiceId: invoice.id } });
    await writeAudit(tx, { actorId: ctx.userId, action: "quote.invoiced", entityType: "quote", entityId: quoteId, changes: { reference: quote.reference, invoice: invoice.reference } });
    return invoice;
  });
}

export async function listQuotes(ctx: AccessContext) {
  assertViews(ctx);
  const rows = await prisma.quote.findMany({
    orderBy: [{ issueDate: "desc" }, { reference: "desc" }],
    take: 300,
    select: {
      id: true,
      reference: true,
      issueDate: true,
      validUntil: true,
      currency: true,
      status: true,
      total: true,
      invoiceId: true,
      customer: { select: { name: true } },
      project: { select: { id: true, name: true } },
    },
  });
  const now = today();
  return rows.map(({ customer, total, ...row }) => ({
    ...row,
    customerName: customer.name,
    total: total.toFixed(3),
    state: quoteState(row, now),
  }));
}

export async function getQuote(ctx: AccessContext, quoteId: string) {
  assertViews(ctx);
  if (!isUuid(quoteId)) throw new NotFoundError();
  const row = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: {
      customer: { select: { id: true, name: true, address: true, city: true, phone: true, email: true, taxId: true } },
      project: { select: { id: true, name: true } },
      invoice: { select: { id: true, reference: true } },
      lines: { orderBy: { position: "asc" } },
    },
  });
  if (!row) throw new NotFoundError();
  return {
    id: row.id,
    reference: row.reference,
    issueDate: row.issueDate,
    validUntil: row.validUntil,
    currency: row.currency,
    status: row.status,
    state: quoteState(row, today()),
    notes: row.notes,
    decisionNote: row.decisionNote,
    sentAt: row.sentAt,
    decidedAt: row.decidedAt,
    customer: row.customer,
    project: row.project,
    invoice: row.invoice,
    subtotal: row.subtotal.toFixed(3),
    taxTotal: row.taxTotal.toFixed(3),
    total: row.total.toFixed(3),
    mayManage: can(ctx, "finance.manage"),
    lines: row.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity.toFixed(3),
      unitPrice: line.unitPrice.toFixed(3),
      taxRate: line.taxRate.toFixed(2),
      lineTotal: line.lineTotal.toFixed(3),
    })),
  };
}

// The quotes of one year, for the annual report: how many, how much, how many accepted.
export async function getQuoteYear(ctx: AccessContext, year: number) {
  assertViews(ctx);
  const rows = await prisma.quote.groupBy({
    by: ["status"],
    where: { issueDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
    _count: { _all: true },
    _sum: { total: true },
  });
  return rows.map((row) => ({ status: row.status, count: row._count._all, total: row._sum.total?.toFixed(3) ?? "0.000" }));
}
