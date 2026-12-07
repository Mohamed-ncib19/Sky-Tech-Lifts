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
