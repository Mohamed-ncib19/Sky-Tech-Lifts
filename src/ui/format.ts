// Display helpers. Amounts arrive as exact decimal text and are never converted
// to floating point; dates stored as calendar days are shown in UTC so the day
// does not shift with the viewer's time zone.

const NBSP = " ";
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(date: Date | null | undefined): string {
  return date ? dayFormat.format(date) : "Not set";
}

export function formatMoney(amount: string, currency: string): string {
  const [whole, fraction = ""] = amount.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${grouped}.${fraction.padEnd(3, "0")}${NBSP}${currency}`;
}
