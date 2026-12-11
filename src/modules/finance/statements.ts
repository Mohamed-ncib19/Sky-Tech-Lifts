import { fromMillis, invoiceState, toMillis } from "@/domain/money";
import { getBillingDetails } from "@/modules/customers";
import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { assertViews, today } from "./finance";

// The customer statement (relevé de compte) and the money figures of one
// year for the annual report. Reads only: "finance.view".

const millis = (value: { toFixed(digits: number): string } | null | undefined) => toMillis(value?.toFixed(3) ?? "0");

// Every issued invoice of the customer with what was paid on it, and what is
// still owed in all. Cancelled invoices and drafts are left out: they are
// owed by no one.
export async function getCustomerStatement(ctx: AccessContext, customerId: string) {
  assertViews(ctx);
  const customer = await getBillingDetails(customerId);
  if (!customer) throw new NotFoundError();
  const invoices = await prisma.invoice.findMany({
    where: { customerId, status: "issued" },
    orderBy: [{ issueDate: "asc" }, { reference: "asc" }],
    select: {
      id: true,
      reference: true,
      issueDate: true,
      dueDate: true,
      currency: true,
      status: true,
      total: true,
      payments: { orderBy: { paidOn: "asc" }, select: { paidOn: true, amount: true, method: true, reference: true } },
    },
  });
  const now = today();
  let invoiced = 0n;
  let paid = 0n;
  const rows = invoices.map((invoice) => {
    const total = millis(invoice.total);
    const received = invoice.payments.reduce((sum, payment) => sum + millis(payment.amount), 0n);
    invoiced += total;
    paid += received;
    return {
      id: invoice.id,
      reference: invoice.reference,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      currency: invoice.currency,
      total: fromMillis(total),
      paid: fromMillis(received),
      owed: fromMillis(total - received),
      state: invoiceState({ status: invoice.status, total: fromMillis(total), paid: fromMillis(received), dueDate: invoice.dueDate }, now),
      payments: invoice.payments.map((payment) => ({ ...payment, amount: payment.amount.toFixed(3) })),
    };
  });
  return {
    customer,
    asOf: now,
    invoices: rows,
    invoiced: fromMillis(invoiced),
    paid: fromMillis(paid),
    owed: fromMillis(invoiced - paid),
    overdue: fromMillis(rows.filter((row) => row.state === "overdue").reduce((sum, row) => sum + toMillis(row.owed), 0n)),
  };
}

type MonthRow = { month: number; amount: string | null };

// The money of one calendar year, month by month, and by customer: what was
// invoiced (issued invoices, tax included), received, spent, and what each
// customer still owes on that year's invoices.
export async function getFinanceYear(ctx: AccessContext, year: number) {
  assertViews(ctx);
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [invoiced, collected, spent, byCustomer, byCategory] = await Promise.all([
    prisma.$queryRaw<MonthRow[]>`
      SELECT extract(month FROM "issue_date")::int AS "month", sum("total")::text AS "amount"
      FROM "invoices" WHERE "status" = 'issued' AND "issue_date" >= ${from} AND "issue_date" < ${to} GROUP BY 1`,
    prisma.$queryRaw<MonthRow[]>`
      SELECT extract(month FROM p."paid_on")::int AS "month", sum(p."amount")::text AS "amount"
      FROM "payments" p JOIN "invoices" i ON i."id" = p."invoice_id"
      WHERE i."status" = 'issued' AND p."paid_on" >= ${from} AND p."paid_on" < ${to} GROUP BY 1`,
    prisma.$queryRaw<MonthRow[]>`
      SELECT extract(month FROM "expense_date")::int AS "month", sum("amount")::text AS "amount"
      FROM "expenses" WHERE "expense_date" >= ${from} AND "expense_date" < ${to} GROUP BY 1`,
    prisma.$queryRaw<{ customer_id: string; invoices: number; invoiced: string; paid: string }[]>`
      SELECT i."customer_id", count(*)::int AS "invoices", sum(i."total")::text AS "invoiced",
             COALESCE(sum((SELECT sum(p."amount") FROM "payments" p WHERE p."invoice_id" = i."id")), 0)::text AS "paid"
      FROM "invoices" i
      WHERE i."status" = 'issued' AND i."issue_date" >= ${from} AND i."issue_date" < ${to}
      GROUP BY 1`,
    prisma.$queryRaw<{ category: string; amount: string }[]>`
      SELECT "category", sum("amount")::text AS "amount" FROM "expenses"
      WHERE "expense_date" >= ${from} AND "expense_date" < ${to} GROUP BY 1 ORDER BY sum("amount") DESC`,
  ]);
  const of = (rows: MonthRow[]) => {
    const map = new Map(rows.map((row) => [row.month, toMillis(row.amount ?? "0")]));
    return Array.from({ length: 12 }, (_, i) => map.get(i + 1) ?? 0n);
  };
  const months = { invoiced: of(invoiced), collected: of(collected), expenses: of(spent) };
  const total = (values: bigint[]) => fromMillis(values.reduce((a, b) => a + b, 0n));
  return {
    months: Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      invoiced: fromMillis(months.invoiced[i]),
      collected: fromMillis(months.collected[i]),
      expenses: fromMillis(months.expenses[i]),
    })),
    invoiced: total(months.invoiced),
    collected: total(months.collected),
    expenses: total(months.expenses),
    net: fromMillis(months.collected.reduce((a, b) => a + b, 0n) - months.expenses.reduce((a, b) => a + b, 0n)),
    byCustomer: byCustomer
      .map((row) => ({
        customerId: row.customer_id,
        invoices: row.invoices,
        invoiced: row.invoiced,
        paid: row.paid,
        owed: fromMillis(toMillis(row.invoiced) - toMillis(row.paid)),
      }))
      .sort((a, b) => (toMillis(b.invoiced) > toMillis(a.invoiced) ? 1 : -1)),
    expensesByCategory: byCategory,
  };
}
