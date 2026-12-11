import { fromMillis, toMillis } from "@/domain/money";
import { categoryLabel, elevatorTypeLabel, labelFor, type TranslationKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/types";
import type { getCustomerStatement, getFinanceYear, getQuoteYear } from "@/modules/finance";
import type { getMaintenanceYear } from "@/modules/maintenance";
import type { getProjectYear } from "@/modules/projects";
import type { getCustomerYear } from "@/modules/customers";
import type { CompanyProfile } from "@/server/company";
import { INK, PdfWriter } from "@/server/pdf";
import { amount, date, footerOf, letterhead, money, monthNames, parties } from "./common";

// The customer statement and the annual report as printed documents.

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;
type Statement = Awaited<ReturnType<typeof getCustomerStatement>>;

const stateKey = (state: string) => `status.invoice.${state}` as TranslationKey;

export async function statementPdf(statement: Statement, company: CompanyProfile, locale: Locale, t: T) {
  const asOf = date(statement.asOf, locale);
  const pdf = await PdfWriter.create({
    title: `${t("pdf.statement")} ${statement.customer.name}`,
    author: company.name,
    onPage: letterhead(company, t("pdf.statement"), t("pdf.asOf", { date: asOf })),
  });
  const c = statement.customer;
  parties(
    pdf,
    { title: t("pdf.from"), lines: [company.name, company.address, company.city, company.taxId ? `${t("pdf.taxId")} ${company.taxId}` : null] },
    { title: t("pdf.customer"), lines: [c.name, c.address, c.city, c.taxId ? `${t("pdf.taxId")} ${c.taxId}` : null] },
  );
  pdf.tiles([
    { label: t("pdf.invoiced"), value: money(statement.invoiced) },
    { label: t("pdf.paid"), value: money(statement.paid) },
    { label: t("pdf.owed"), value: money(statement.owed) },
    { label: t("pdf.overdue"), value: money(statement.overdue) },
  ]);
  pdf.heading(t("pdf.invoices"));
  if (statement.invoices.length === 0) pdf.text(t("pdf.noInvoices"), { color: INK.muted });
  else
    pdf.table(
      [
        { label: t("pdf.number"), width: 0.16 },
        { label: t("pdf.date"), width: 0.12 },
        { label: t("pdf.dueDate"), width: 0.12 },
        { label: t("pdf.total"), width: 0.15, align: "right" },
        { label: t("pdf.paid"), width: 0.15, align: "right" },
        { label: t("pdf.owed"), width: 0.15, align: "right" },
        { label: t("pdf.state"), width: 0.15 },
      ],
      statement.invoices.map((row) => [row.reference, date(row.issueDate, locale), date(row.dueDate, locale), amount(row.total), amount(row.paid), amount(row.owed), t(stateKey(row.state))]),
      { total: [t("pdf.totalRow"), "", "", amount(statement.invoiced), amount(statement.paid), amount(statement.owed), ""] },
    );
  const payments = statement.invoices.flatMap((row) => row.payments.map((payment) => ({ ...payment, invoice: row.reference })));
  if (payments.length > 0) {
    pdf.heading(t("pdf.payments"));
    pdf.table(
      [
        { label: t("pdf.date"), width: 0.16 },
        { label: t("pdf.invoice"), width: 0.2 },
        { label: t("pdf.method"), width: 0.22 },
        { label: t("pdf.reference"), width: 0.22 },
        { label: t("pdf.amount"), width: 0.2, align: "right" },
      ],
      payments
        .sort((a, b) => a.paidOn.getTime() - b.paidOn.getTime())
        .map((payment) => [date(payment.paidOn, locale), payment.invoice, labelFor("payment", payment.method, locale, payment.method), payment.reference ?? "-", amount(payment.amount)]),
    );
  }
  if (company.rib && statement.owed !== "0.000") {
    pdf.space(12);
    pdf.text(t("pdf.payment"), { size: 8, bold: true, color: INK.blue });
    pdf.text([company.bank, `RIB ${company.rib}`].filter(Boolean).join("  ·  "));
  }
  return pdf.finish(() => footerOf(company, t));
}

type Annual = {
  year: number;
  finance: Awaited<ReturnType<typeof getFinanceYear>> | null;
  quotes: Awaited<ReturnType<typeof getQuoteYear>> | null;
  projects: Awaited<ReturnType<typeof getProjectYear>> | null;
  maintenance: Awaited<ReturnType<typeof getMaintenanceYear>> | null;
  customers: Awaited<ReturnType<typeof getCustomerYear>> | null;
};

const num = (value: string) => Number(value);
// Axis labels: "120 k" rather than "120000.000".
const short = (value: number) => (value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)} M` : value >= 1000 ? `${Math.round(value / 1000)} k` : String(Math.round(value)));

export async function annualReportPdf(report: Annual, company: CompanyProfile, locale: Locale, t: T) {
  const pdf = await PdfWriter.create({
    title: `${t("pdf.annual")} ${report.year}`,
    author: company.name,
    onPage: letterhead(company, t("pdf.annual"), String(report.year)),
  });
  const months = monthNames(locale);
  pdf.text(t("pdf.annualIntro", { year: report.year, date: date(new Date(), locale) }), { color: INK.muted, size: 9 });
  pdf.space(6);

  // ── Income ──
  if (report.finance) {
    const f = report.finance;
    pdf.heading(t("pdf.sec.income"));
    pdf.tiles([
      { label: t("pdf.invoiced"), value: money(f.invoiced), note: t("pdf.taxIncluded") },
      { label: t("pdf.collected"), value: money(f.collected) },
      { label: t("pdf.expenses"), value: money(f.expenses) },
      { label: t("pdf.netCash"), value: money(f.net), note: t("pdf.netCashNote") },
    ]);
    pdf.barChart({
      labels: months,
      series: [
        { name: t("pdf.invoiced"), values: f.months.map((m) => num(m.invoiced)) },
        { name: t("pdf.collected"), values: f.months.map((m) => num(m.collected)) },
        { name: t("pdf.expenses"), values: f.months.map((m) => num(m.expenses)) },
      ],
      format: short,
    });
    pdf.table(
      [
        { label: t("pdf.month"), width: 0.2 },
        { label: `${t("pdf.invoiced")} (TND)`, width: 0.2, align: "right" },
        { label: `${t("pdf.collected")} (TND)`, width: 0.2, align: "right" },
        { label: `${t("pdf.expenses")} (TND)`, width: 0.2, align: "right" },
        { label: `${t("pdf.net")} (TND)`, width: 0.2, align: "right" },
      ],
      f.months.map((m, i) => [months[i], amount(m.invoiced), amount(m.collected), amount(m.expenses), amount(fromMillis(toMillis(m.collected) - toMillis(m.expenses)))]),
      { total: [t("pdf.totalRow"), amount(f.invoiced), amount(f.collected), amount(f.expenses), amount(f.net)] },
    );
    if (f.expensesByCategory.length > 0) {
      pdf.heading(t("pdf.sec.expenses"), 11);
      pdf.rankBars(
        f.expensesByCategory.map((row) => ({ label: labelFor("expense", row.category, locale, row.category), value: num(row.amount), display: money(row.amount) })),
        INK.series[2],
      );
    }
    if (report.quotes && report.quotes.length > 0) {
      const q = report.quotes;
      const count = (status: string) => q.find((row) => row.status === status)?.count ?? 0;
      const sent = q.filter((row) => row.status !== "draft" && row.status !== "cancelled").reduce((sum, row) => sum + row.count, 0);
      pdf.heading(t("pdf.sec.quotes"), 11);
      pdf.tiles([
        { label: t("pdf.quotesIssued"), value: String(q.reduce((sum, row) => sum + row.count, 0)) },
        { label: t("pdf.quotesAccepted"), value: String(count("accepted")) },
        { label: t("pdf.acceptRate"), value: sent ? `${Math.round((count("accepted") / sent) * 100)} %` : "-" },
        { label: t("pdf.acceptedValue"), value: money(q.find((row) => row.status === "accepted")?.total ?? "0.000") },
      ]);
    }
  }

  // ── Elevators sold ──
  if (report.projects) {
    const p = report.projects;
    pdf.heading(t("pdf.sec.elevators"));
    pdf.tiles([
      { label: t("pdf.projectsStarted"), value: String(p.projectsStarted) },
      { label: t("pdf.elevatorsSold"), value: String(p.elevatorsSold) },
      { label: t("pdf.projectsCompleted"), value: String(p.projectsCompleted) },
      { label: t("pdf.contractValue"), value: money(p.contractValue) },
    ]);
    if (p.byType.length === 0) pdf.text(t("pdf.noSales"), { color: INK.muted });
    else {
      pdf.text(t("pdf.byType"), { size: 9, bold: true, color: INK.navy });
      pdf.space(4);
      pdf.rankBars(p.byType.map((row) => ({ label: elevatorTypeLabel(row.type, locale) ?? t("pdf.typeUnknown"), value: row.count, display: String(row.count) })));
      pdf.space(6);
      pdf.table(
        [
          { label: t("pdf.type"), width: 0.4 },
          { label: t("pdf.elevators"), width: 0.2, align: "right" },
          { label: t("pdf.share"), width: 0.2, align: "right" },
          { label: t("pdf.customers"), width: 0.2, align: "right" },
        ],
        p.byType.map((row) => [elevatorTypeLabel(row.type, locale) ?? t("pdf.typeUnknown"), String(row.count), `${Math.round((row.count / p.elevatorsSold) * 100)} %`, String(row.customers)]),
      );
      if (p.byMaker.some((row) => row.maker || row.model)) {
        pdf.space(8);
        pdf.text(t("pdf.byMaker"), { size: 9, bold: true, color: INK.navy });
        pdf.space(4);
        pdf.table(
          [
            { label: t("pdf.manufacturer"), width: 0.4 },
            { label: t("pdf.model"), width: 0.4 },
            { label: t("pdf.elevators"), width: 0.2, align: "right" },
          ],
          p.byMaker.map((row) => [row.maker ?? "-", row.model ?? "-", String(row.count)]),
        );
      }
    }
  }

  // ── Faults ──
  if (report.maintenance) {
    const m = report.maintenance;
    pdf.heading(t("pdf.sec.faults"));
    pdf.tiles([
      { label: t("pdf.requests"), value: String(m.requests) },
      { label: t("pdf.faults"), value: String(m.faults), note: t("pdf.faultsNote") },
      { label: t("pdf.visitsDone"), value: String(m.visitsCompleted) },
      { label: t("pdf.faultyElevators"), value: String(m.faultyElevators.length) },
    ]);
    pdf.barChart({
      labels: months,
      series: [
        { name: t("pdf.faults"), values: m.byMonth.map((row) => row.faults) },
        { name: t("pdf.planned"), values: m.byMonth.map((row) => row.planned) },
      ],
      height: 120,
      integer: true,
      format: (value) => String(Math.round(value)),
    });
    if (m.faultyElevators.length === 0) pdf.text(t("pdf.noFaults"), { color: INK.muted });
    else {
      pdf.text(t("pdf.faultyList"), { size: 9, bold: true, color: INK.navy });
      pdf.space(4);
      pdf.table(
        [
          { label: t("pdf.elevator"), width: 0.14 },
          { label: t("pdf.customerBuilding"), width: 0.3 },
          { label: t("pdf.type"), width: 0.14 },
          { label: t("pdf.faults"), width: 0.08, align: "right" },
          { label: t("pdf.mainIssues"), width: 0.22 },
          { label: t("pdf.last"), width: 0.12 },
        ],
        m.faultyElevators.map((row) => [
          row.reference,
          `${row.customer}\n${row.building}`,
          elevatorTypeLabel(row.type, locale) ?? "-",
          String(row.faults),
          row.categories.map((entry) => `${categoryLabel(entry.category, locale)} (${entry.count})`).join(", "),
          date(row.last, locale),
        ]),
      );
    }
    if (m.byCategory.length > 0) {
      pdf.space(6);
      pdf.text(t("pdf.byCategory"), { size: 9, bold: true, color: INK.navy });
      pdf.space(4);
      pdf.rankBars(m.byCategory.map((row) => ({ label: categoryLabel(row.category, locale), value: row.count, display: String(row.count) })), INK.series[1]);
    }
  }

  // ── Clients ──
  if (report.customers) {
    const c = report.customers;
    pdf.heading(t("pdf.sec.clients"));
    pdf.tiles([
      { label: t("pdf.customersActive"), value: String(c.total) },
      { label: t("pdf.customersNew"), value: String(c.added) },
      { label: t("pdf.buildings"), value: String(c.buildings) },
      { label: t("pdf.customersBilled"), value: String(report.finance?.byCustomer.length ?? 0) },
    ]);
    if (report.finance && report.finance.byCustomer.length > 0) {
      const rows = report.finance.byCustomer.slice(0, 25);
      pdf.text(t("pdf.topClients"), { size: 9, bold: true, color: INK.navy });
      pdf.space(4);
      pdf.table(
        [
          { label: t("pdf.customer"), width: 0.3 },
          { label: t("pdf.city"), width: 0.14 },
          { label: t("pdf.invoicesCount"), width: 0.1, align: "right" },
          { label: `${t("pdf.invoiced")} (TND)`, width: 0.16, align: "right" },
          { label: `${t("pdf.paid")} (TND)`, width: 0.15, align: "right" },
          { label: `${t("pdf.owed")} (TND)`, width: 0.15, align: "right" },
        ],
        rows.map((row) => {
          const named = c.names.get(row.customerId);
          return [named?.name ?? "-", named?.city ?? "-", String(row.invoices), amount(row.invoiced), amount(row.paid), amount(row.owed)];
        }),
      );
    }
  }
  if (!report.finance && !report.projects && !report.maintenance && !report.customers) pdf.text(t("pdf.nothing"), { color: INK.muted });
  return pdf.finish(() => footerOf(company, t));
}
