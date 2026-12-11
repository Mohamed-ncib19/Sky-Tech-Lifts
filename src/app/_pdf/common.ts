import type { TranslationKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/types";
import type { CompanyProfile } from "@/server/company";
import { A4, INK, PdfWriter } from "@/server/pdf";

// What every printed document shares: the letterhead, the two address blocks,
// money and dates written for the reader, and the footer.

const SP = " ";
// "12 500.000 TND": groups of three, three decimals, as TND amounts are written.
export function money(amount: string, currency = "TND") {
  const negative = amount.startsWith("-");
  const [whole, fraction = ""] = amount.replace("-", "").split(".");
  return `${negative ? "-" : ""}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, SP)}.${fraction.padEnd(3, "0").slice(0, 3)} ${currency}`;
}
// Without the currency, for table columns that state it in the heading.
export const amount = (value: string) => money(value, "").trim();

export function quantity(value: string) {
  return value.includes(".") ? value.replace(/\.?0+$/, "") : value;
}

export function date(value: Date | null | undefined, locale: Locale) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(value);
}

export function monthNames(locale: Locale) {
  return Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, i, 1))).replace(".", ""),
  );
}

// The navy band at the top of each page: the company's name on the left, the
// kind of document on the right; on the first page also the company's details.
export function letterhead(company: CompanyProfile, title: string, subtitle?: string) {
  return (pdf: PdfWriter, first: boolean) => {
    const height = first ? 78 : 34;
    pdf.rect(0, A4.height - height, A4.width, height, INK.navy);
    pdf.rect(0, A4.height - height - 3, A4.width, 3, INK.blue);
    if (first) {
      pdf.at(company.name, pdf.left, A4.height - 38, { size: 19, bold: true, color: INK.white });
      const line = [company.address, company.city].filter(Boolean).join(", ");
      const contact = [company.phone, company.email, company.website].filter(Boolean).join("  ·  ");
      if (line) pdf.at(line, pdf.left, A4.height - 54, { size: 8.5, color: INK.white });
      if (contact) pdf.at(contact, pdf.left, A4.height - 66, { size: 8.5, color: INK.white });
      pdf.at(title.toUpperCase(), pdf.left, A4.height - 40, { size: 17, bold: true, color: INK.white, width: pdf.contentWidth, align: "right" });
      if (subtitle) pdf.at(subtitle, pdf.left, A4.height - 58, { size: 10, color: INK.white, width: pdf.contentWidth, align: "right" });
    } else {
      pdf.at(company.name, pdf.left, A4.height - 22, { size: 10, bold: true, color: INK.white });
      pdf.at([title, subtitle].filter(Boolean).join("  ·  "), pdf.left, A4.height - 22, { size: 9, color: INK.white, width: pdf.contentWidth, align: "right" });
    }
    pdf.y = A4.height - height - 24;
  };
}

// Two blocks side by side: who issues the document and who it is for.
export function parties(
  pdf: PdfWriter,
  left: { title: string; lines: (string | null | undefined)[] },
  right: { title: string; lines: (string | null | undefined)[] },
) {
  const top = pdf.y;
  const half = (pdf.contentWidth - 16) / 2;
  const block = (x: number, part: { title: string; lines: (string | null | undefined)[] }, tinted: boolean) => {
    const lines = part.lines.filter((line): line is string => Boolean(line));
    const height = 26 + lines.length * 13 + 8;
    if (tinted) pdf.rect(x, top - height, half, height, INK.band);
    pdf.at(part.title.toUpperCase(), x + 10, top - 16, { size: 7.5, bold: true, color: INK.blue });
    lines.forEach((line, i) => pdf.at(line, x + 10, top - 31 - i * 13, { size: i === 0 ? 10.5 : 9, bold: i === 0, color: i === 0 ? INK.navy : INK.text }));
    return height;
  };
  const h1 = block(pdf.left, left, false);
  const h2 = block(pdf.left + half + 16, right, true);
  pdf.y = top - Math.max(h1, h2) - 14;
}

// Label and value pairs on one row (number, date, due date...).
export function facts(pdf: PdfWriter, items: { label: string; value: string }[]) {
  const width = pdf.contentWidth / items.length;
  pdf.ensure(40);
  pdf.rule();
  items.forEach((item, i) => {
    pdf.at(item.label.toUpperCase(), pdf.left + i * width, pdf.y - 13, { size: 7, bold: true, color: INK.muted });
    pdf.at(item.value, pdf.left + i * width, pdf.y - 27, { size: 10, bold: true, color: INK.navy });
  });
  pdf.y -= 36;
  pdf.rule();
  pdf.space(14);
}

// The totals box on the right under a table of lines.
export function totals(pdf: PdfWriter, rows: { label: string; value: string; strong?: boolean }[]) {
  const width = 230;
  const x = pdf.right - width;
  const height = rows.length * 18 + 12;
  pdf.ensure(height + 10);
  pdf.space(10);
  pdf.rect(x, pdf.y - height, width, height, INK.band);
  rows.forEach((row, i) => {
    const y = pdf.y - 18 - i * 18;
    if (row.strong) pdf.rect(x, y - 6, width, 18, INK.navy);
    pdf.at(row.label, x + 10, y, { size: row.strong ? 10 : 9, bold: row.strong, color: row.strong ? INK.white : INK.muted });
    pdf.at(row.value, x + 10, y, { size: row.strong ? 10.5 : 9.5, bold: true, color: row.strong ? INK.white : INK.text, width: width - 20, align: "right" });
  });
  pdf.y -= height + 12;
}

export function footerOf(company: CompanyProfile, t: (key: TranslationKey) => string) {
  return [company.name, company.taxId ? `${t("pdf.taxId")} ${company.taxId}` : null, company.registry ? `${t("pdf.registry")} ${company.registry}` : null]
    .filter(Boolean)
    .join("  ·  ");
}
