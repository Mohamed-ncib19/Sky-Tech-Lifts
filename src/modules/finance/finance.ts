import { z } from "zod";
import { EXPENSE_CATEGORIES, LINE_ITEMS_MAX, PAYMENT_METHODS, computeInvoice, fromMillis, invoiceState, toMillis } from "@/domain/money";
import { sumMaterialCostByProject } from "@/modules/inventory";
import { listProjectOptions } from "@/modules/projects";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";

// Customer invoices and payments, supplier invoices and expenses, and the
// figures drawn from them (Module G). Reads need "finance.view", changes
// "finance.manage": no other role sees any of it (RBAC-08).

export function assertViews(ctx: AccessContext) {
  if (!can(ctx, "finance.view")) throw new ForbiddenError();
}
export function assertManages(ctx: AccessContext) {
  if (!can(ctx, "finance.manage")) throw new ForbiddenError();
}
export const id = (message: string) => z.string().refine(isUuid, message);
export const text = (max: number) => z.string().trim().max(max).optional().transform((value) => value || null);
export const money = (message: string) => z.string().trim().regex(/^\d{1,11}(\.\d{1,3})?$/, message);
export const today = () => new Date(new Date().toISOString().slice(0, 10));
const keys = <T extends Record<string, string>>(record: T) => Object.keys(record) as [keyof T & string, ...(keyof T & string)[]];

// ───────────── Customer invoices ─────────────

// The lines of an invoice or a quote.
export const lineItemsSchema = z
  .array(
    z.object({
      description: z.string().trim().min(1, "Each line needs a description.").max(300),
      quantity: money("The quantity is a number.").refine((value) => toMillis(value) > 0n, "The quantity must be above zero."),
      unitPrice: money("The unit price is a number."),
      taxRate: z.string().trim().regex(/^\d{1,2}(\.\d{1,2})?$/, "The tax rate is a percentage, for example 19."),
    }),
  )
  .min(1, "Add at least one line.")
  .max(LINE_ITEMS_MAX);

export const invoiceSchema = z
  .object({
    customerId: id("Choose a customer."),
    projectId: id("Unknown project.").optional(),
    issueDate: z.date({ error: "Choose the date of the invoice." }),
    dueDate: z.date().optional(),
    notes: text(2000),
    lines: lineItemsSchema,
  })
  .refine((data) => !data.dueDate || data.dueDate >= data.issueDate, { message: "The due date cannot be before the invoice date." });
export type InvoiceInput = z.input<typeof invoiceSchema>;

export async function createInvoice(ctx: AccessContext, input: InvoiceInput) {
  assertManages(ctx);
  const data = parseInput(invoiceSchema, input);
  return prisma.$transaction((tx) => insertInvoice(tx, ctx, data));
}

// Writes a draft invoice and its lines in the caller's transaction: a new
// invoice, or the invoice made from an accepted quote (./quotes.ts).
export async function insertInvoice(tx: Tx, ctx: AccessContext, data: z.output<typeof invoiceSchema>) {
  const totals = computeInvoice(data.lines);
  {
    const reference = await nextReference(tx, "INV", { width: 4 });
    let invoice;
    try {
      invoice = await tx.invoice.create({
        data: {
          reference,
          issueDate: data.issueDate,
          dueDate: data.dueDate,
          notes: data.notes,
          subtotal: totals.subtotal,
          taxTotal: totals.taxTotal,
          total: totals.total,
          createdById: ctx.userId,
          customer: { connect: { id: data.customerId } },
          // A project of another customer is not found.
          ...(data.projectId ? { project: { connect: { id: data.projectId, customerId: data.customerId } } } : {}),
          lines: { create: data.lines.map((line, index) => ({ ...line, position: index + 1, lineTotal: totals.lines[index].lineTotal })) },
        },
        select: { id: true, reference: true },
      });
    } catch {
      throw new ValidationError("invoice_invalid", "The customer was not found, or the project is not one of this customer.");
    }
    await writeAudit(tx, { actorId: ctx.userId, action: "invoice.created", entityType: "invoice", entityId: invoice.id, changes: { reference, total: totals.total } });
    return invoice;
  }
}

async function changeInvoice(ctx: AccessContext, invoiceId: string, from: string[], data: { status: string; cancelReason?: string }, action: string) {
  assertManages(ctx);
  if (!isUuid(invoiceId)) throw new NotFoundError();
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "invoices" WHERE "id" = ${invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId }, select: { status: true, reference: true, _count: { select: { payments: true } } } });
    if (!invoice) throw new NotFoundError();
    if (!from.includes(invoice.status)) throw new ValidationError("invoice_state", "This invoice is no longer in a state that allows it.");
    if (data.status === "cancelled" && invoice._count.payments > 0) {
      throw new ValidationError("invoice_paid", "This invoice has payments: it cannot be cancelled.");
    }
    await tx.invoice.update({ where: { id: invoiceId }, data });
    await writeAudit(tx, { actorId: ctx.userId, action, entityType: "invoice", entityId: invoiceId, changes: { reference: invoice.reference, ...(data.cancelReason ? { reason: data.cancelReason } : {}) } });
  });
}

// A draft can still be cancelled without trace of a debt; once issued the customer owes it.
export const issueInvoice = (ctx: AccessContext, invoiceId: string) => changeInvoice(ctx, invoiceId, ["draft"], { status: "issued" }, "invoice.issued");

export async function cancelInvoice(ctx: AccessContext, invoiceId: string, reason: string) {
  const cancelReason = reason.trim().slice(0, 500);
  if (!cancelReason) throw new ValidationError("reason_required", "Say why the invoice is cancelled.");
  await changeInvoice(ctx, invoiceId, ["draft", "issued"], { status: "cancelled", cancelReason }, "invoice.cancelled");
}

const paymentSchema = z.object({
  invoiceId: id("Unknown invoice."),
  paidOn: z.date({ error: "Choose the day of the payment." }),
  amount: money("The amount is a number.").refine((value) => toMillis(value) > 0n, "The amount must be above zero."),
  method: z.enum(keys(PAYMENT_METHODS), { error: "Choose how it was paid." }),
  reference: text(100),
  note: text(500),
});

// A payment against an issued invoice, never above what is still owed.
export async function recordPayment(ctx: AccessContext, input: z.input<typeof paymentSchema>) {
  assertManages(ctx);
  const data = parseInput(paymentSchema, input);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "invoices" WHERE "id" = ${data.invoiceId}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id: data.invoiceId }, select: { status: true, total: true, reference: true } });
    if (!invoice) throw new NotFoundError();
    if (invoice.status !== "issued") throw new ValidationError("invoice_state", "A payment is recorded against an issued invoice.");
    const paid = await tx.payment.aggregate({ where: { invoiceId: data.invoiceId }, _sum: { amount: true } });
    const owed = toMillis(invoice.total.toFixed(3)) - toMillis(paid._sum.amount?.toFixed(3) ?? "0");
    if (toMillis(data.amount) > owed) throw new ValidationError("payment_too_high", `Only ${fromMillis(owed)} is still owed on this invoice.`);
    const payment = await tx.payment.create({ data: { ...data, recordedById: ctx.userId } });
    await writeAudit(tx, { actorId: ctx.userId, action: "payment.recorded", entityType: "invoice", entityId: data.invoiceId, changes: { reference: invoice.reference, amount: data.amount } });
    return payment;
  });
}

export async function listInvoices(ctx: AccessContext) {
  assertViews(ctx);
  const [rows, paid] = await Promise.all([
    prisma.invoice.findMany({
      orderBy: [{ issueDate: "desc" }, { reference: "desc" }],
      take: 300,
      select: { id: true, reference: true, issueDate: true, dueDate: true, currency: true, status: true, total: true, customer: { select: { name: true } }, project: { select: { id: true, name: true } } },
    }),
    prisma.payment.groupBy({ by: ["invoiceId"], _sum: { amount: true } }),
  ]);
  const paidOf = new Map(paid.map((row) => [row.invoiceId, row._sum.amount?.toFixed(3) ?? "0.000"]));
  const now = today();
  return rows.map((row) => {
    const total = row.total.toFixed(3);
    const paidAmount = paidOf.get(row.id) ?? "0.000";
    return {
      id: row.id,
      reference: row.reference,
      issueDate: row.issueDate,
      dueDate: row.dueDate,
      currency: row.currency,
      customerName: row.customer.name,
      project: row.project,
      total,
      paid: paidAmount,
      owed: row.status === "issued" ? fromMillis(toMillis(total) - toMillis(paidAmount)) : "0.000",
      state: invoiceState({ status: row.status, total, paid: paidAmount, dueDate: row.dueDate }, now),
    };
  });
}

export async function getInvoice(ctx: AccessContext, invoiceId: string) {
  assertViews(ctx);
  if (!isUuid(invoiceId)) throw new NotFoundError();
  const row = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      customer: { select: { id: true, name: true, address: true, city: true, phone: true, email: true, taxId: true } },
      project: { select: { id: true, name: true } },
      lines: { orderBy: { position: "asc" } },
      payments: { orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!row) throw new NotFoundError();
  const total = row.total.toFixed(3);
  const paid = fromMillis(row.payments.reduce((sum, payment) => sum + toMillis(payment.amount.toFixed(3)), 0n));
  return {
    id: row.id,
    reference: row.reference,
    issueDate: row.issueDate,
    dueDate: row.dueDate,
    currency: row.currency,
    status: row.status,
    notes: row.notes,
    cancelReason: row.cancelReason,
    customer: row.customer,
    project: row.project,
    subtotal: row.subtotal.toFixed(3),
    taxTotal: row.taxTotal.toFixed(3),
    total,
    paid,
    owed: row.status === "issued" ? fromMillis(toMillis(total) - toMillis(paid)) : "0.000",
    state: invoiceState({ status: row.status, total, paid, dueDate: row.dueDate }, today()),
    mayManage: can(ctx, "finance.manage"),
    lines: row.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity.toFixed(3),
      unitPrice: line.unitPrice.toFixed(3),
      taxRate: line.taxRate.toFixed(2),
      lineTotal: line.lineTotal.toFixed(3),
    })),
    payments: row.payments.map((payment) => ({ id: payment.id, paidOn: payment.paidOn, amount: payment.amount.toFixed(3), method: payment.method, reference: payment.reference, note: payment.note })),
  };
}

// ───────────── Supplier invoices and expenses ─────────────

const expenseSchema = z.object({
  supplierId: id("Unknown supplier.").optional(),
  documentNumber: text(100),
  projectId: id("Unknown project.").optional(),
  category: z.enum(keys(EXPENSE_CATEGORIES), { error: "Choose a category." }),
  description: z.string().trim().min(1, "Describe the expense.").max(300),
  amount: money("The amount is a number.").refine((value) => toMillis(value) > 0n, "The amount must be above zero."),
  expenseDate: z.date({ error: "Choose the date of the expense." }),
  dueDate: z.date().optional(),
  paid: z.boolean().default(false),
});

export async function recordExpense(ctx: AccessContext, input: z.input<typeof expenseSchema>) {
  assertManages(ctx);
  const { paid, ...data } = parseInput(expenseSchema, input);
  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense
      .create({ data: { ...data, paidOn: paid ? data.expenseDate : null, recordedById: ctx.userId } })
      .catch(() => {
        throw new ValidationError("expense_invalid", "The supplier or the project of this expense does not exist.");
      });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "expense.recorded",
      entityType: "expense",
      entityId: expense.id,
      projectId: data.projectId,
      changes: { amount: data.amount, category: data.category },
    });
    return expense;
  });
}

export async function markExpensePaid(ctx: AccessContext, expenseId: string, paidOn: Date = today()) {
  assertManages(ctx);
  if (!isUuid(expenseId)) throw new NotFoundError();
  await prisma.$transaction(async (tx) => {
    const done = await tx.expense.updateMany({ where: { id: expenseId, paidOn: null }, data: { paidOn } });
    if (done.count === 0) throw new ValidationError("expense_state", "This expense is already paid, or it does not exist.");
    await writeAudit(tx, { actorId: ctx.userId, action: "expense.paid", entityType: "expense", entityId: expenseId });
  });
}

export async function listExpenses(ctx: AccessContext) {
  assertViews(ctx);
  const rows = await prisma.expense.findMany({
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    take: 300,
    select: {
      id: true,
      documentNumber: true,
      category: true,
      description: true,
      amount: true,
      currency: true,
      expenseDate: true,
      dueDate: true,
      paidOn: true,
      supplier: { select: { name: true } },
      project: { select: { id: true, name: true } },
    },
  });
  return rows.map(({ amount, supplier, ...row }) => ({ ...row, amount: amount.toFixed(3), supplierName: supplier?.name ?? null }));
}

// ───────────── Figures ─────────────

const sum = (value: { toFixed(digits: number): string } | null | undefined) => toMillis(value?.toFixed(3) ?? "0");

// The money in and out: invoiced (issued invoices, tax included), received,
// still owed, expenses and what is not paid of them.
export async function getFinanceSummary(ctx: AccessContext) {
  assertViews(ctx);
  const [invoiced, received, expenses, unpaid, overdue] = await Promise.all([
    prisma.invoice.aggregate({ where: { status: "issued" }, _sum: { total: true } }),
    prisma.payment.aggregate({ where: { invoice: { status: "issued" } }, _sum: { amount: true } }),
    prisma.expense.aggregate({ _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { paidOn: null }, _sum: { amount: true } }),
    // Issued, past their due date and not paid in full: counted in the database.
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS "count" FROM "invoices" i
      WHERE i."status" = 'issued' AND i."due_date" < ${today()}
        AND i."total" > COALESCE((SELECT sum(p."amount") FROM "payments" p WHERE p."invoice_id" = i."id"), 0)`,
  ]);
  const invoicedMillis = sum(invoiced._sum.total);
  const receivedMillis = sum(received._sum.amount);
  return {
    invoiced: fromMillis(invoicedMillis),
    received: fromMillis(receivedMillis),
    outstanding: fromMillis(invoicedMillis - receivedMillis),
    expenses: fromMillis(sum(expenses._sum.amount)),
    expensesUnpaid: fromMillis(sum(unpaid._sum.amount)),
    pastDueInvoices: Number(overdue[0]?.count ?? 0),
  };
}

// Per project: what was invoiced without tax, what was received, the expenses
// charged to it, the materials it consumed, and what is left (P6-007).
export async function getProjectProfitability(ctx: AccessContext) {
  assertViews(ctx);
  const [projects, invoices, payments, expenses, materials] = await Promise.all([
    listProjectOptions(ctx),
    prisma.invoice.findMany({ where: { status: "issued", projectId: { not: null } }, take: 5000, select: { id: true, projectId: true, subtotal: true } }),
    prisma.payment.groupBy({ by: ["invoiceId"], where: { invoice: { status: "issued", projectId: { not: null } } }, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ["projectId"], where: { projectId: { not: null } }, _sum: { amount: true } }),
    sumMaterialCostByProject(ctx),
  ]);
  const paidOf = new Map(payments.map((row) => [row.invoiceId, sum(row._sum.amount)]));
  const figures = new Map<string, { invoiced: bigint; received: bigint; expenses: bigint; materials: bigint }>();
  const entry = (projectId: string) => {
    if (!figures.has(projectId)) figures.set(projectId, { invoiced: 0n, received: 0n, expenses: 0n, materials: 0n });
    return figures.get(projectId)!;
  };
  for (const invoice of invoices) {
    const line = entry(invoice.projectId!);
    line.invoiced += sum(invoice.subtotal);
    line.received += paidOf.get(invoice.id) ?? 0n;
  }
  for (const expense of expenses) entry(expense.projectId!).expenses += sum(expense._sum.amount);
  for (const [projectId, cost] of Object.entries(materials)) entry(projectId).materials += toMillis(cost);
  return projects
    .filter((project) => figures.has(project.id))
    .map((project) => {
      const line = figures.get(project.id)!;
      return {
        projectId: project.id,
        projectName: project.name,
        invoiced: fromMillis(line.invoiced),
        received: fromMillis(line.received),
        expenses: fromMillis(line.expenses),
        materials: fromMillis(line.materials),
        margin: fromMillis(line.invoiced - line.expenses - line.materials),
      };
    });
}

// What a project's finance part shows on the project page (P2-007).
export async function getProjectFinance(ctx: AccessContext, projectId: string) {
  if (!can(ctx, "finance.view")) return null;
  const [invoices, expenses, profitability] = await Promise.all([listInvoices(ctx), listExpenses(ctx), getProjectProfitability(ctx)]);
  return {
    invoices: invoices.filter((invoice) => invoice.project?.id === projectId),
    expenses: expenses.filter((expense) => expense.project?.id === projectId),
    figures: profitability.find((line) => line.projectId === projectId) ?? null,
  };
}

// ───────────── Trends (dashboard) ─────────────

// The first day of each of the last `span` months, this month last, as
// "YYYY-MM" keys. Months with no money still get a key, so a chart has no gap.
function lastMonths(span: number, now: Date) {
  return Array.from({ length: span }, (_, i) => {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (span - 1 - i), 1));
    return { key: day.toISOString().slice(0, 7), first: day };
  });
}

type MonthRow = { month: string; amount: { toFixed(digits: number): string } | null };

// Month by month, the last 12 months by default: what was invoiced (issued
// invoices, tax included, by invoice date), what was collected (payments on
// issued invoices, by payment date) and what was spent (expenses, by date).
export async function getMonthlyCashflow(ctx: AccessContext, months = 12) {
  assertViews(ctx);
  const span = Math.min(Math.max(Math.trunc(months) || 12, 1), 36);
  const keys = lastMonths(span, today());
  const from = keys[0].first;
  const [invoiced, collected, spent] = await Promise.all([
    prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(i."issue_date", 'YYYY-MM') AS "month", sum(i."total") AS "amount"
      FROM "invoices" i
      WHERE i."status" = 'issued' AND i."issue_date" >= ${from}
      GROUP BY 1`,
    prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(p."paid_on", 'YYYY-MM') AS "month", sum(p."amount") AS "amount"
      FROM "payments" p JOIN "invoices" i ON i."id" = p."invoice_id"
      WHERE i."status" = 'issued' AND p."paid_on" >= ${from}
      GROUP BY 1`,
    prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(e."expense_date", 'YYYY-MM') AS "month", sum(e."amount") AS "amount"
      FROM "expenses" e
      WHERE e."expense_date" >= ${from}
      GROUP BY 1`,
  ]);
  const byMonth = (rows: MonthRow[]) => new Map(rows.map((row) => [row.month, fromMillis(sum(row.amount))]));
  const [inv, col, exp] = [byMonth(invoiced), byMonth(collected), byMonth(spent)];
  return keys.map(({ key }) => ({
    month: key,
    invoiced: inv.get(key) ?? "0.000",
    collected: col.get(key) ?? "0.000",
    expenses: exp.get(key) ?? "0.000",
  }));
}

// What customers still owe on issued invoices, by how late it is: not yet due
// (or no due date), 1-30, 31-60 and more than 60 days past the due date.
export async function getReceivablesAging(ctx: AccessContext) {
  assertViews(ctx);
  const rows = await prisma.$queryRaw<{ bucket: string; owed: { toFixed(digits: number): string } | null; invoices: bigint }[]>`
    WITH owed AS (
      SELECT i."id", i."due_date",
             i."total" - COALESCE((SELECT sum(p."amount") FROM "payments" p WHERE p."invoice_id" = i."id"), 0) AS "owed"
      FROM "invoices" i
      WHERE i."status" = 'issued'
    )
    SELECT CASE
             WHEN "due_date" IS NULL OR "due_date" >= ${today()} THEN 'current'
             WHEN ${today()}::date - "due_date" <= 30 THEN 'late30'
             WHEN ${today()}::date - "due_date" <= 60 THEN 'late60'
             ELSE 'late90'
           END AS "bucket",
           sum("owed") AS "owed", count(*) AS "invoices"
    FROM owed WHERE "owed" > 0
    GROUP BY 1`;
  const found = new Map(rows.map((row) => [row.bucket, row]));
  return (["current", "late30", "late60", "late90"] as const).map((bucket) => ({
    bucket,
    owed: fromMillis(sum(found.get(bucket)?.owed)),
    invoices: Number(found.get(bucket)?.invoices ?? 0),
  }));
}
