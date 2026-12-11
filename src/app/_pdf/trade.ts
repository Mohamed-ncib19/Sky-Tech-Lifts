import type { getInvoice, getQuote } from "@/modules/finance";
import type { TranslationKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/types";
import type { CompanyProfile } from "@/server/company";
import { INK, PdfWriter } from "@/server/pdf";
import { amount, date, facts, footerOf, letterhead, money, parties, quantity, totals } from "./common";

// The quote (devis) and the invoice as printed documents.

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;
type Quote = Awaited<ReturnType<typeof getQuote>>;
type Invoice = Awaited<ReturnType<typeof getInvoice>>;
type Customer = { name: string; address: string | null; city: string | null; phone?: string | null; email?: string | null; taxId?: string | null };
type Line = { description: string; quantity: string; unitPrice: string; taxRate: string; lineTotal: string };

function companyLines(company: CompanyProfile, t: T) {
  return [
    company.name,
    company.address,
    company.city,
    company.taxId ? `${t("pdf.taxId")} ${company.taxId}` : null,
    company.registry ? `${t("pdf.registry")} ${company.registry}` : null,
  ];
}

function customerLines(customer: Customer, t: T) {
  return [
    customer.name,
    customer.address,
    customer.city,
    customer.taxId ? `${t("pdf.taxId")} ${customer.taxId}` : null,
    [customer.phone, customer.email].filter(Boolean).join("  ·  ") || null,
  ];
}

function lineTable(pdf: PdfWriter, lines: Line[], currency: string, t: T) {
  pdf.table(
    [
      { label: "#", width: 0.05 },
      { label: t("pdf.description"), width: 0.41 },
      { label: t("pdf.qty"), width: 0.09, align: "right" },
      { label: `${t("pdf.unitPrice")} (${currency})`, width: 0.16, align: "right" },
      { label: t("pdf.vat"), width: 0.09, align: "right" },
      { label: `${t("pdf.amountHt")} (${currency})`, width: 0.2, align: "right" },
    ],
    lines.map((line, i) => [String(i + 1), line.description, quantity(line.quantity), amount(line.unitPrice), `${quantity(line.taxRate)} %`, amount(line.lineTotal)]),
  );
}

function notes(pdf: PdfWriter, title: string, body: string | null | undefined) {
  if (!body) return;
  pdf.ensure(50);
  pdf.text(title, { size: 8, bold: true, color: INK.blue });
  pdf.text(body, { size: 9, color: INK.text });
  pdf.space(8);
}

export async function quotePdf(quote: Quote, company: CompanyProfile, locale: Locale, t: T) {
  const pdf = await PdfWriter.create({ title: `${t("pdf.quote")} ${quote.reference}`, author: company.name, onPage: letterhead(company, t("pdf.quote"), quote.reference) });
  parties(pdf, { title: t("pdf.from"), lines: companyLines(company, t) }, { title: t("pdf.quoteFor"), lines: customerLines(quote.customer, t) });
  facts(pdf, [
    { label: t("pdf.number"), value: quote.reference },
    { label: t("pdf.date"), value: date(quote.issueDate, locale) },
    { label: t("pdf.validUntil"), value: date(quote.validUntil, locale) },
    { label: t("pdf.project"), value: quote.project?.name ?? "-" },
  ]);
  lineTable(pdf, quote.lines, quote.currency, t);
  totals(pdf, [
    { label: t("pdf.subtotalHt"), value: money(quote.subtotal, quote.currency) },
    { label: t("pdf.vatTotal"), value: money(quote.taxTotal, quote.currency) },
    { label: t("pdf.totalTtc"), value: money(quote.total, quote.currency), strong: true },
  ]);
  notes(pdf, t("pdf.notes"), quote.notes);
  notes(pdf, t("pdf.terms"), company.quoteTerms);
  // "Bon pour accord": where the customer signs to accept.
  pdf.ensure(110);
  pdf.space(10);
  const width = 250;
  const x = pdf.right - width;
  pdf.at(t("pdf.acceptance"), x, pdf.y - 10, { size: 9, bold: true, color: INK.navy });
  pdf.at(t("pdf.acceptanceHint"), x, pdf.y - 23, { size: 7.5, color: INK.muted });
  pdf.page.drawRectangle({ x, y: pdf.y - 100, width, height: 70, borderColor: INK.rule, borderWidth: 0.8 });
  pdf.y -= 110;
  return pdf.finish(() => footerOf(company, t));
}

export async function invoicePdf(invoice: Invoice, company: CompanyProfile, locale: Locale, t: T) {
  const draft = invoice.status === "draft";
  const title = draft ? t("pdf.invoiceDraft") : invoice.status === "cancelled" ? t("pdf.invoiceCancelled") : t("pdf.invoice");
  const pdf = await PdfWriter.create({ title: `${title} ${invoice.reference}`, author: company.name, onPage: letterhead(company, title, invoice.reference) });
  parties(pdf, { title: t("pdf.from"), lines: companyLines(company, t) }, { title: t("pdf.billTo"), lines: customerLines(invoice.customer, t) });
  facts(pdf, [
    { label: t("pdf.number"), value: invoice.reference },
    { label: t("pdf.date"), value: date(invoice.issueDate, locale) },
    { label: t("pdf.dueDate"), value: date(invoice.dueDate, locale) },
    { label: t("pdf.project"), value: invoice.project?.name ?? "-" },
  ]);
  lineTable(pdf, invoice.lines, invoice.currency, t);
  const rows = [
    { label: t("pdf.subtotalHt"), value: money(invoice.subtotal, invoice.currency) },
    { label: t("pdf.vatTotal"), value: money(invoice.taxTotal, invoice.currency) },
    { label: t("pdf.totalTtc"), value: money(invoice.total, invoice.currency), strong: true },
  ];
  if (invoice.status === "issued" && invoice.paid !== "0.000") {
    rows.push({ label: t("pdf.paid"), value: money(invoice.paid, invoice.currency) }, { label: t("pdf.owed"), value: money(invoice.owed, invoice.currency) });
  }
  totals(pdf, rows);
  if (invoice.cancelReason) notes(pdf, t("pdf.cancelled"), invoice.cancelReason);
  notes(pdf, t("pdf.notes"), invoice.notes);
  if (company.rib && !draft) notes(pdf, t("pdf.payment"), [company.bank, `RIB ${company.rib}`].filter(Boolean).join("  ·  "));
  return pdf.finish(() => footerOf(company, t));
}
