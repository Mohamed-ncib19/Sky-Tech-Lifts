import { labelFor, statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getCustomerYear } from "@/modules/customers";
import { getFinanceSummary, getFinanceYear, getQuoteYear, getReceivablesAging } from "@/modules/finance";
import type { AccessContext } from "@/server/policy/can";
import { BarList, CashflowChart, SegmentedBar, type CashflowMonth, type Segment } from "@/ui/dashboard-charts";
import { Grid, HStack, Link, MetadataList, MetadataListItem, ProgressBar, Text, VStack } from "@/ui/ds";
import { formatMoney } from "@/ui/format";
import { KpiCard, Panel } from "@/ui/kpi";
import { KPI_COLUMNS, MAIN_AND_SIDE, THREE_COLUMNS, monthNames } from "./shared";

const CURRENCY = "TND";
const CUSTOMER_ROWS = 8;
const amount = (value: string) => Number.parseFloat(value) || 0;

// Money in figures, for one year: invoiced, collected, spent and what is left,
// month by month; who is billed most and who owes most; what the expenses went
// on; how the quotes ended. Receivables are shown as they stand today. Each
// figure opens the list behind it. Needs "finance.view" (checked by the services).
export async function FinanceBoard({ ctx, year }: { ctx: AccessContext; year: number }) {
  const { locale, t } = await getTranslator();
  const [figures, quotes, aging, summary] = await Promise.all([getFinanceYear(ctx, year), getQuoteYear(ctx, year), getReceivablesAging(ctx), getFinanceSummary(ctx)]);
  const customers = await getCustomerYear(
    ctx,
    year,
    figures.byCustomer.map((row) => row.customerId),
  );
  const tnd = (value: string) => formatMoney(value, CURRENCY);
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const nameOf = (id: string) => customers.names.get(id)?.name ?? "-";

  const names = monthNames(year, locale);
  const months: CashflowMonth[] = figures.months.map((row) => ({
    ...names[row.month - 1],
    invoiced: amount(row.invoiced),
    collected: amount(row.collected),
    expenses: amount(row.expenses),
    invoicedText: tnd(row.invoiced),
    collectedText: tnd(row.collected),
    expensesText: tnd(row.expenses),
  }));
  const hasMonths = months.some((m) => m.invoiced || m.collected || m.expenses);
  const net = amount(figures.net);
  const yearRate = pct(amount(figures.collected), amount(figures.invoiced));
  const collectionRate = pct(amount(summary.received), amount(summary.invoiced));

  const agingSegments: Segment[] = aging.map((bucket) => ({
    key: bucket.bucket,
    label: `${t(`board.recv.${bucket.bucket}`)} · ${t("board.recv.invoices", { count: bucket.invoices })}`,
    value: amount(bucket.owed),
    valueText: tnd(bucket.owed),
    color: ({ current: "sev0", late30: "sev1", late60: "sev2", late90: "sev3" } as const)[bucket.bucket],
  }));

  const debtors = figures.byCustomer.filter((row) => amount(row.owed) > 0).sort((a, b) => amount(b.owed) - amount(a.owed));
  const quoteCount = quotes.reduce((sum, row) => sum + row.count, 0);
  const accepted = quotes.find((row) => row.status === "accepted")?.count ?? 0;

  return (
    <>
      <Grid columns={KPI_COLUMNS} gap={4}>
        <KpiCard
          label={t("stats.fin.invoiced", { year })}
          value={tnd(figures.invoiced)}
          note={t("stats.fin.customersBilled", { count: figures.byCustomer.length })}
          icon="finance"
          disc="blue"
          href="/admin/finance?tab=invoices"
        />
        <KpiCard
          label={t("stats.fin.collected", { year })}
          value={tnd(figures.collected)}
          note={t("stats.fin.rateNote", { pct: yearRate })}
          icon="done"
          disc="green"
          href="/admin/finance?tab=invoices"
          footer={<ProgressBar label={t("stats.fin.rateNote", { pct: yearRate })} isLabelHidden value={yearRate} max={100} variant={yearRate < 60 ? "warning" : "success"} />}
        />
        <KpiCard label={t("stats.fin.expenses", { year })} value={tnd(figures.expenses)} icon="reports" disc="orange" href="/admin/finance?tab=expenses" />
        <KpiCard
          label={t("stats.fin.net", { year })}
          value={tnd(figures.net)}
          note={t("stats.fin.netNote")}
          tone={net < 0 ? "error" : "default"}
          icon="dashboard"
          disc={net < 0 ? "red" : "teal"}
          href="/admin/finance?tab=projects"
        />
      </Grid>

      <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
        <Panel title={t("stats.fin.perMonth", { year })} subtitle={t("board.cash.amounts", { currency: CURRENCY })} isRegion actions={<Link href="/admin/finance">{t("common.open")}</Link>}>
          {hasMonths ? <CashflowChart months={months} label={t("stats.fin.perMonth", { year })} /> : <Text color="secondary">{t("stats.noneThisYear")}</Text>}
        </Panel>
        <Panel title={t("board.recv.title")} subtitle={t("stats.fin.recvToday")} isRegion actions={<Link href="/admin/finance?tab=invoices">{t("common.open")}</Link>}>
          <VStack gap={1}>
            <HStack hAlign="between" vAlign="end" gap={2}>
              <Text type="supporting" color="secondary">
                {t("board.recv.rate")}
              </Text>
              <Text weight="semibold">{collectionRate}%</Text>
            </HStack>
            <ProgressBar label={t("board.recv.rate")} isLabelHidden value={collectionRate} max={100} variant={collectionRate < 60 ? "warning" : "success"} />
            <Text type="supporting" color="secondary">
              {t("board.recv.rateNote", { collected: tnd(summary.received), invoiced: tnd(summary.invoiced) })}
            </Text>
          </VStack>
          {amount(summary.outstanding) > 0 ? <SegmentedBar segments={agingSegments} label={t("board.recv.title")} /> : <Text color="secondary">{t("board.recv.none")}</Text>}
          <MetadataList>
            <MetadataListItem label={t("dash.chart.outstanding")}>{tnd(summary.outstanding)}</MetadataListItem>
            <MetadataListItem label={t("board.recv.unpaidExpenses")}>{tnd(summary.expensesUnpaid)}</MetadataListItem>
          </MetadataList>
        </Panel>
      </Grid>

      <Grid columns={THREE_COLUMNS} gap={5} align="start">
        <Panel title={t("stats.fin.topCustomers", { year })} subtitle={t("stats.fin.topCustomersHint")} isRegion>
          {figures.byCustomer.length > 0 ? (
            <BarList
              label={t("stats.fin.topCustomers", { year })}
              rows={figures.byCustomer.slice(0, CUSTOMER_ROWS).map((row) => ({
                key: row.customerId,
                label: nameOf(row.customerId),
                value: amount(row.invoiced),
                valueText: tnd(row.invoiced),
                href: `/admin/customers/${row.customerId}`,
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.fin.debtors", { year })} subtitle={t("stats.fin.debtorsHint")} isRegion>
          {debtors.length > 0 ? (
            <BarList
              label={t("stats.fin.debtors", { year })}
              color="orange"
              rows={debtors.slice(0, CUSTOMER_ROWS).map((row) => ({
                key: row.customerId,
                label: nameOf(row.customerId),
                value: amount(row.owed),
                valueText: tnd(row.owed),
                href: `/admin/customers/${row.customerId}`,
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.fin.noDebtors")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.fin.byCategory", { year })} isRegion actions={<Link href="/admin/finance?tab=expenses">{t("common.viewAll")}</Link>}>
          {figures.expensesByCategory.length > 0 ? (
            <BarList
              label={t("stats.fin.byCategory", { year })}
              color="teal"
              rows={figures.expensesByCategory.map((row) => ({
                key: row.category,
                label: labelFor("expense", row.category, locale, row.category),
                value: amount(row.amount),
                valueText: tnd(row.amount),
                href: "/admin/finance?tab=expenses",
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
      </Grid>

      <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
        <Panel
          title={t("stats.fin.quotes", { year })}
          subtitle={quoteCount > 0 ? t("stats.fin.quotesHint", { count: quoteCount, pct: pct(accepted, quoteCount) }) : undefined}
          isRegion
          actions={<Link href="/admin/finance?tab=quotes">{t("common.viewAll")}</Link>}>
          {quotes.length > 0 ? (
            <BarList
              label={t("stats.fin.quotes", { year })}
              color="neutral"
              rows={quotes
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((row) => ({
                  key: row.status,
                  label: statusLabel(`quote.${row.status}`, locale),
                  value: row.count,
                  valueText: `${row.count} · ${tnd(row.total)}`,
                  href: "/admin/finance?tab=quotes",
                  color: row.status === "accepted" ? ("green" as const) : undefined,
                }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.fin.customers")} isRegion actions={<Link href="/admin/customers">{t("common.viewAll")}</Link>}>
          <MetadataList>
            <MetadataListItem label={t("stats.fin.customersTotal")}>{customers.total}</MetadataListItem>
            <MetadataListItem label={t("stats.fin.customersAdded", { year })}>{customers.added}</MetadataListItem>
            <MetadataListItem label={t("stats.fin.buildings")}>{customers.buildings}</MetadataListItem>
            <MetadataListItem label={t("stats.fin.customersBilledLabel", { year })}>{figures.byCustomer.length}</MetadataListItem>
          </MetadataList>
        </Panel>
      </Grid>
    </>
  );
}
