import type { Metadata } from "next";
import { EXPENSE_CATEGORIES } from "@/domain/money";
import { getTranslator } from "@/i18n/server";
import { getFinanceSummary, getProjectProfitability, listExpenses, listInvoices } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { listSupplierOptions } from "@/modules/inventory";
import { listProjectOptions } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { ExpenseForm } from "@/ui/business-forms";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, Grid, Link, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { formatDate, formatMoney } from "@/ui/format";
import { EmptyState, KpiCard } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";
import { markExpensePaidAction, recordExpenseAction } from "./actions";

export const metadata: Metadata = { title: "Finance" };

const TABS = ["invoices", "expenses", "projects"] as const;
const CURRENCY = "TND";

// Money in and out (Module G): customer invoices and what is still owed,
// expenses, and project profitability.
export default async function FinancePage({ searchParams }: PageProps<"/admin/finance">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { tab: requested } = await searchParams;
  const tab = TABS.find((key) => key === requested) ?? "invoices";
  const mayManage = can(session.ctx, "finance.manage");
  const summary = await orNotFound(getFinanceSummary(session.ctx));
  const [invoices, expenses, projects, suppliers, projectOptions] = await Promise.all([
    tab === "invoices" ? listInvoices(session.ctx) : [],
    tab === "expenses" ? listExpenses(session.ctx) : [],
    tab === "projects" ? getProjectProfitability(session.ctx) : [],
    tab === "expenses" && mayManage ? listSupplierOptions(session.ctx) : [],
    tab === "expenses" && mayManage ? listProjectOptions(session.ctx) : [],
  ]);

  return (
    <Page
      title={t("pages.finance.title")}
      actions={mayManage ? <Button label={t("pages.finance.newInvoice")} href="/admin/finance/invoices/new" variant="primary" /> : null}>
      <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
        <KpiCard
          label={t("dash.chart.invoiced")}
          value={formatMoney(summary.invoiced, CURRENCY)}
          note={locale === "fr" ? "Factures émises, TTC" : "Issued invoices, tax included"}
          icon="finance"
        />
        <KpiCard label={t("dash.kpi.collected")} value={formatMoney(summary.received, CURRENCY)} tone="success" icon="done" />
        <KpiCard
          label={t("dash.kpi.receivables")}
          value={formatMoney(summary.outstanding, CURRENCY)}
          note={
            summary.pastDueInvoices > 0
              ? t("dash.kpi.overdueInvoices", { count: summary.pastDueInvoices })
              : t("dash.kpi.nothingOverdue")
          }
          tone={summary.pastDueInvoices > 0 ? "error" : "accent"}
          icon="problem"
        />
        <KpiCard
          label={t("dash.kpi.expenses")}
          value={formatMoney(summary.expenses, CURRENCY)}
          note={t("dash.kpi.unpaidExpenses", { amount: formatMoney(summary.expensesUnpaid, CURRENCY) })}
          icon="reports"
        />
      </Grid>
      <PageTabs
        label={t("pages.finance.title")}
        value={tab}
        tabs={[
          { value: "invoices", label: t("pages.finance.tabInvoices"), href: "/admin/finance" },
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
          <TableRegion label={`${t("pages.finance.tabInvoices")} (${invoices.length})`}>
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
            <TableRegion label={`${t("pages.finance.tabExpenses")} (${expenses.length})`}>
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
                      <ButtonForm
                        action={markExpensePaidAction.bind(null, expense.id)}
                        label={`${t("pages.finance.markPaid")}: ${expense.description}`}
                        shown={t("pages.finance.markPaid")}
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
