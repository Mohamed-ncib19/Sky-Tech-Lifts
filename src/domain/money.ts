// Exact money arithmetic (Module G). Amounts are text with up to three
// decimals ("1250.500", TND has three) and are computed as whole thousandths:
// no floating point anywhere.

export const toMillis = (amount: string | { toString(): string }): bigint => {
  const [whole, fraction = ""] = String(amount).trim().split(".");
  const negative = whole.startsWith("-");
  const digits = BigInt(whole.replace("-", "") || "0") * 1000n + BigInt((fraction + "000").slice(0, 3));
  return negative ? -digits : digits;
};

export const fromMillis = (millis: bigint): string => {
  const negative = millis < 0n;
  const value = negative ? -millis : millis;
  return `${negative ? "-" : ""}${value / 1000n}.${String(value % 1000n).padStart(3, "0")}`;
};

const roundDiv = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;

// The most lines an invoice or a quote holds (the finance module refuses more).
export const LINE_ITEMS_MAX = 30;

export type InvoiceLineInput = { quantity: string; unitPrice: string; taxRate: string };

// Each line: quantity x unit price, rounded to the thousandth; its tax is the
// line total x rate, rounded to the thousandth. Totals are sums of the lines.
export function computeInvoice(lines: InvoiceLineInput[]) {
  let subtotal = 0n;
  let taxTotal = 0n;
  const computed = lines.map((line) => {
    const lineTotal = roundDiv(toMillis(line.quantity) * toMillis(line.unitPrice), 1000n);
    // The rate has two decimals: "19" -> 1900 hundredths of a percent.
    const [whole, fraction = ""] = line.taxRate.trim().split(".");
    const rate = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2));
    subtotal += lineTotal;
    taxTotal += roundDiv(lineTotal * rate, 10_000n);
    return { lineTotal: fromMillis(lineTotal) };
  });
  return { lines: computed, subtotal: fromMillis(subtotal), taxTotal: fromMillis(taxTotal), total: fromMillis(subtotal + taxTotal) };
}

export type InvoiceState = "draft" | "cancelled" | "paid" | "partly_paid" | "overdue" | "issued";

// What an invoice is today. "Paid" and "overdue" are derived, never stored.
export function invoiceState(invoice: { status: string; total: string; paid: string; dueDate: Date | null }, today: Date): InvoiceState {
  if (invoice.status === "draft" || invoice.status === "cancelled") return invoice.status;
  const paid = toMillis(invoice.paid);
  if (paid >= toMillis(invoice.total)) return "paid";
  if (invoice.dueDate && invoice.dueDate < today) return "overdue";
  return paid > 0n ? "partly_paid" : "issued";
}

export const PAYMENT_METHODS = { transfer: "Bank transfer", cheque: "Cheque", cash: "Cash", card: "Card", other: "Other" } as const;
export const EXPENSE_CATEGORIES = {
  materials: "Materials and parts",
  subcontracting: "Subcontracting",
  transport: "Transport",
  salaries: "Salaries",
  rent: "Rent and utilities",
  tools: "Tools and equipment",
  taxes: "Taxes and fees",
  other: "Other",
} as const;

export type QuoteState = "draft" | "sent" | "expired" | "accepted" | "declined" | "cancelled";

// What a quote is today. "Expired" is derived: sent, not answered, and past
// the date it was valid until.
export function quoteState(quote: { status: string; validUntil: Date | null }, today: Date): QuoteState {
  if (quote.status === "sent" && quote.validUntil && quote.validUntil < today) return "expired";
  return quote.status as QuoteState;
}

// The automatic payment reminders of an issued invoice that is not paid, by
// days from its due date (negative: before it). One of each, ever.
export const REMINDER_STEPS = [
  { kind: "due_soon", day: -3 },
  { kind: "overdue", day: 1 },
  { kind: "overdue_15", day: 15 },
  { kind: "overdue_30", day: 30 },
] as const;
export type ReminderKind = (typeof REMINDER_STEPS)[number]["kind"] | "manual";

// The reminder an invoice is due today: the latest step reached and not yet
// sent. Older steps that were missed (the server was down) are not sent late.
export function reminderDue(dueDate: Date, today: Date, sent: string[]): ReminderKind | null {
  const days = Math.round((today.getTime() - dueDate.getTime()) / 86_400_000);
  const reached = REMINDER_STEPS.filter((step) => days >= step.day);
  const latest = reached.at(-1);
  if (!latest || sent.includes(latest.kind)) return null;
  // Before the due date only "due_soon" applies; after it, only the overdue steps.
  if (latest.kind === "due_soon" && days >= 0) return null;
  return latest.kind;
}

// The standard VAT rate in Tunisia, in percent: what a new line for an
// elevator starts with. The person writing the invoice can change it.
export const STANDARD_VAT_RATE = "19";
