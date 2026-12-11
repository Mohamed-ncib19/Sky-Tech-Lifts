import { EXPENSE_CATEGORIES } from "@/domain/money";
import { getTranslator, pageTitle } from "@/i18n/server";
import { getFinanceSummary, getMonthlyCashflow, getProjectProfitability, listExpenses, listInvoices, listQuotes } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { listSupplierOptions } from "@/modules/inventory";
import { listProjectOptions } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { ExpenseForm } from "@/ui/business-forms";
import { DataTable, TableRegion } from "@/ui/data-table";
import { MonthColumns, type MonthColumn } from "@/ui/dashboard-charts";
import { TrendChip } from "@/ui/dashboard-widgets";
import { Button, Grid, HStack, Link, Text, VStack } from "@/ui/ds";
import { ConfirmAction } from "@/ui/fields";
import { formatDate, formatMoney } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { RecordRows } from "@/ui/work-lists";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";
import { markExpensePaidAction, recordExpenseAction } from "./actions";

export const generateMetadata = pageTitle("pages.finance.title");

const TABS = ["invoices", "quotes", "expenses", "projects"] as const;
const CURRENCY = "TND";
// The revenue chart beside the latest invoices, as in the page mockup.
const MAIN_AND_SIDE = "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]";
const RECENT_INVOICES = 5;

// Money in and out (Module G): customer invoices and what is still owed,
// expenses, and project profitability.
export default async function FinancePage({ searchParams }: PageProps<"/admin/finance">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { tab: requested } = await searchParams;
  const tab = TABS.find((key) => key === requested) ?? "invoices";
  const mayManage = can(session.ctx, "finance.manage");
  const [summary, cashflow] = await Promise.all([orNotFound(getFinanceSummary(session.ctx)), getMonthlyCashflow(session.ctx, 12)]);
  // Collected per month over the last twelve, for the revenue chart and the trend chip.
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const monthShort = new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" });
  const monthLong = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  const revenue: MonthColumn[] = cashflow.map((m) => {
    const day = new Date(`${m.month}-01T00:00:00Z`);
    return { key: m.month, short: monthShort.format(day).replace(".", ""), long: monthLong.format(day), values: [Number.parseFloat(m.collected) || 0], texts: [formatMoney(m.collected, CURRENCY)] };
  });
  const collectedChange =
    revenue.length >= 2 ? (
      <TrendChip compact current={revenue.at(-1)!.values[0]} previous={revenue.at(-2)!.values[0]} goodWhen="up" period={t("dash.trend.collectedVsLastMonth")} />
    ) : undefined;
  const [invoices, quotes, expenses, projects, suppliers, projectOptions] = await Promise.all([
    tab === "invoices" ? listInvoices(session.ctx) : [],
    tab === "quotes" ? listQuotes(session.ctx) : [],
    tab === "expenses" ? listExpenses(session.ctx) : [],
    tab === "projects" ? getProjectProfitability(session.ctx) : [],
    tab === "expenses" && mayManage ? listSupplierOptions(session.ctx) : [],
    tab === "expenses" && mayManage ? listProjectOptions(session.ctx) : [],
  ]);

  return (
    <Page
      title={t("pages.finance.title")}
      subtitle={t("pages.finance.subtitle")}
      actions={
        mayManage ? (
          <HStack gap={2}>
            <Button label={t("quote.new")} href="/admin/finance/quotes/new" variant="secondary" />
            <Button label={t("pages.finance.newInvoice")} href="/admin/finance/invoices/new" variant="primary" />
          </HStack>
        ) : null
      }>
      <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
        <KpiCard
          label={t("dash.chart.invoiced")}
          value={formatMoney(summary.invoiced, CURRENCY)}
          note={t("fin.issuedNote")}
          icon="finance"
          disc="blue"
        />
        <KpiCard label={t("dash.kpi.collected")} value={formatMoney(summary.received, CURRENCY)} icon="done" disc="green" change={collectedChange} />
        <KpiCard
          label={t("dash.kpi.receivables")}
          value={formatMoney(summary.outstanding, CURRENCY)}
          note={
            summary.pastDueInvoices > 0
              ? t("dash.kpi.overdueInvoices", { count: summary.pastDueInvoices })
              : t("dash.kpi.nothingOverdue")
          }
          tone={summary.pastDueInvoices > 0 ? "error" : "default"}
          icon="problem"
          disc="orange"
        />
        <KpiCard
          label={t("dash.kpi.expenses")}
          value={formatMoney(summary.expenses, CURRENCY)}
          note={t("dash.kpi.unpaidExpenses", { amount: formatMoney(summary.expensesUnpaid, CURRENCY) })}
          icon="reports"
          disc="purple"
        />
      </Grid>
      {tab === "invoices" && invoices.length > 0 ? (
        <Grid gap={4} align="stretch" className={MAIN_AND_SIDE}>
          <Panel title={t("fin.revenue.title")} subtitle={t("fin.revenue.hint", { currency: CURRENCY })} isRegion>
            {revenue.some((m) => m.values[0] > 0) ? (
              <MonthColumns label={t("fin.revenue.title")} series={[{ label: t("dash.kpi.collected"), color: "blue" }]} months={revenue} height={200} variant="line" />
            ) : (
              <Text color="secondary">{t("board.cash.empty")}</Text>
            )}
          </Panel>
          <Panel title={t("fin.recent.title")} isRegion>
            <RecordRows
              label={t("fin.recent.title")}
              rows={invoices.slice(0, RECENT_INVOICES).map((invoice) => ({
                id: invoice.id,
                href: `/admin/finance/invoices/${invoice.id}`,
                title: <Text className="font-condensed tabular-nums">{invoice.reference}</Text>,
                detail: (
                  <Text type="supporting" color="secondary">
                    {[formatDate(invoice.issueDate, locale), invoice.customerName].join(" · ")}
                  </Text>
                ),
                end: (
                  <HStack gap={2} vAlign="center">
                    <Text weight="semibold" className="tabular-nums">
                      {formatMoney(invoice.total, invoice.currency)}
                    </Text>
                    <StatusBadge status={`invoice.${invoice.state}`} />
                  </HStack>
                ),
              }))}
            />
          </Panel>
        </Grid>
      ) : null}
      <PageTabs
        label={t("pages.finance.title")}
        value={tab}
        tabs={[
          { value: "invoices", label: t("pages.finance.tabInvoices"), href: "/admin/finance" },
          { value: "quotes", label: t("quote.tab"), href: "/admin/finance?tab=quotes" },
          { value: "expenses", label: t("pages.finance.tabExpenses"), href: "/admin/finance?tab=expenses" },
          { value: "projects", label: t("pages.finance.tabProjects"), href: "/admin/finance?tab=projects" },
        ]}
      />

      {tab === "invoices" ? (
        invoices.length === 0 ? (
          <EmptyState
            title={t("pages.finance.noInvoicesTitle")}
            description={t("pages.finance.noInvoicesDesc")}
            actionLabel={mayManage ? t("pages.finance.newInvoice") : undefined}
            actionHref="/admin/finance/invoices/new"
          />
        ) : (
          <TableRegion label={t("pages.finance.tabInvoices")} count={invoices.length}>
            <DataTable
              label={t("pages.finance.tabInvoices")}
              columns={[
                { key: "invoice", header: t("col.invoice"), minWidth: 140 },
                { key: "customer", header: t("col.customer"), grow: 2, minWidth: 190 },
                { key: "date", header: t("col.date"), minWidth: 120 },
                { key: "total", header: t("col.total"), align: "end", minWidth: 130 },
                { key: "owed", header: t("col.owed"), align: "end", minWidth: 130 },
                { key: "state", header: t("col.state"), minWidth: 120 },
              ]}
              rows={invoices.map((invoice) => ({
                id: invoice.id,
                cells: {
                  invoice: (
                    <Link href={`/admin/finance/invoices/${invoice.id}`} className="font-condensed tabular-nums">
                      {invoice.reference}
                    </Link>
                  ),
                  customer: (
                    <VStack gap={0}>
                      <Text>{invoice.customerName}</Text>
                      {invoice.project ? (
                        <Text type="supporting" color="secondary">
                          {invoice.project.name}
                        </Text>
                      ) : null}
                    </VStack>
                  ),
                  date: (
                    <VStack gap={0}>
                      <Text>{formatDate(invoice.issueDate, locale)}</Text>
                      {invoice.dueDate ? (
                        <Text type="supporting" color="secondary">
                          {t("pages.finance.duePrefix", { date: formatDate(invoice.dueDate, locale) })}
                        </Text>
                      ) : null}
                    </VStack>
                  ),
                  total: formatMoney(invoice.total, invoice.currency),
                  owed: formatMoney(invoice.owed, invoice.currency),
                  state: <StatusBadge status={`invoice.${invoice.state}`} />,
                },
              }))}
            />
          </TableRegion>
        )
      ) : null}

      {tab === "quotes" ? (
        quotes.length === 0 ? (
          <EmptyState
            title={t("quote.emptyTitle")}
            description={t("quote.emptyDesc")}
            actionLabel={mayManage ? t("quote.new") : undefined}
            actionHref="/admin/finance/quotes/new"
          />
        ) : (
          <TableRegion label={t("quote.tab")} count={quotes.length}>
            <DataTable
              label={t("quote.tab")}
              columns={[
                { key: "quote", header: t("quote.col"), minWidth: 140 },
                { key: "customer", header: t("col.customer"), grow: 2, minWidth: 190 },
                { key: "date", header: t("col.date"), minWidth: 120 },
                { key: "total", header: t("col.total"), align: "end", minWidth: 130 },
                { key: "state", header: t("col.state"), minWidth: 120 },
              ]}
              rows={quotes.map((quote) => ({
                id: quote.id,
                cells: {
                  quote: (
                    <Link href={`/admin/finance/quotes/${quote.id}`} className="font-condensed tabular-nums">
                      {quote.reference}
                    </Link>
                  ),
                  customer: (
                    <VStack gap={0}>
                      <Text>{quote.customerName}</Text>
                      {quote.project ? (
                        <Text type="supporting" color="secondary">
                          {quote.project.name}
                        </Text>
                      ) : null}
                    </VStack>
                  ),
                  date: (
                    <VStack gap={0}>
                      <Text>{formatDate(quote.issueDate, locale)}</Text>
                      {quote.validUntil ? (
                        <Text type="supporting" color="secondary">
                          {t("quote.validPrefix", { date: formatDate(quote.validUntil, locale) })}
                        </Text>
                      ) : null}
                    </VStack>
                  ),
                  total: formatMoney(quote.total, quote.currency),
                  state: <StatusBadge status={`quote.${quote.state}`} />,
                },
              }))}
            />
          </TableRegion>
        )
      ) : null}

      {tab === "expenses" ? (
        <>
          {mayManage ? (
            <ActionDialog
              container="drawer"
              label={t("pages.finance.newExpense")}
              icon="add"
              description={t("pages.finance.newExpenseDesc")}>
              <ExpenseForm
                action={recordExpenseAction}
                suppliers={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
                projects={projectOptions.map((project) => ({ value: project.id, label: project.name }))}
              />
            </ActionDialog>
          ) : null}
          {expenses.length === 0 ? (
            <EmptyState title={t("pages.finance.noExpensesTitle")} description={t("pages.finance.noExpensesDesc")} />
          ) : (
            <TableRegion label={t("pages.finance.tabExpenses")} count={expenses.length}>
              <DataTable
                label={t("pages.finance.tabExpenses")}
                columns={[
                  { key: "what", header: t("col.expense"), grow: 2.2, minWidth: 210 },
                  { key: "date", header: t("col.date"), minWidth: 120 },
                  { key: "amount", header: t("col.amount"), align: "end", minWidth: 130 },
                  { key: "state", header: t("col.state"), minWidth: 150 },
                ]}
                rows={expenses.map((expense) => ({
                  id: expense.id,
                  cells: {
                    what: (
                      <VStack gap={0}>
                        <Text>{expense.description}</Text>
                        <Text type="supporting" color="secondary">
                          {[
                            EXPENSE_CATEGORIES[expense.category as keyof typeof EXPENSE_CATEGORIES] ?? expense.category,
                            expense.supplierName,
                            expense.documentNumber,
                            expense.project?.name,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </Text>
                      </VStack>
                    ),
                    date: formatDate(expense.expenseDate, locale),
                    amount: formatMoney(expense.amount, expense.currency),
                    state: expense.paidOn ? (
                      <StatusBadge status="invoice.paid" />
                    ) : mayManage ? (
                      <ConfirmAction
                        action={markExpensePaidAction.bind(null, expense.id)}
                        label={`${t("pages.finance.markPaid")}: ${expense.description}`}
                        shown={t("pages.finance.markPaid")}
                        description={t("fin.markPaidDesc", { amount: formatMoney(expense.amount, CURRENCY) })}
                        confirm={t("pages.finance.markPaid")}
                        tone="primary"
                        size="sm"
                      />
                    ) : (
                      <StatusBadge status="expense.unpaid" />
                    ),
                  },
                }))}
              />
            </TableRegion>
          )}
        </>
      ) : null}

      {tab === "projects" ? (
        projects.length === 0 ? (
          <EmptyState title={t("pages.finance.noProjectsTitle")} description={t("pages.finance.noProjectsDesc")} />
        ) : (
          <TableRegion label={t("pages.finance.tabProjects")}>
            <DataTable
              label={t("pages.finance.tabProjects")}
              columns={[
                { key: "project", header: t("col.project"), grow: 2, minWidth: 200 },
                { key: "invoiced", header: t("col.invoiced"), align: "end", minWidth: 150 },
                { key: "received", header: t("col.received"), align: "end", minWidth: 130 },
                { key: "expenses", header: t("col.expenses"), align: "end", minWidth: 130 },
                { key: "materials", header: t("col.materials"), align: "end", minWidth: 130 },
                { key: "margin", header: t("col.margin"), align: "end", minWidth: 130 },
              ]}
              rows={projects.map((line) => ({
                id: line.projectId,
                cells: {
                  project: <Link href={`/admin/projects/${line.projectId}?tab=finance`}>{line.projectName}</Link>,
                  invoiced: formatMoney(line.invoiced, CURRENCY),
                  received: formatMoney(line.received, CURRENCY),
                  expenses: formatMoney(line.expenses, CURRENCY),
                  materials: formatMoney(line.materials, CURRENCY),
                  margin: formatMoney(line.margin, CURRENCY),
                },
              }))}
            />
          </TableRegion>
        )
      ) : null}
    </Page>
  );
}
