import type { ReactNode } from "react";
import { statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { listRecentActivity } from "@/modules/activity";
import { getAdminDashboard, getAttention } from "@/modules/dashboard";
import { getFinanceSummary, getMonthlyCashflow } from "@/modules/finance";
import { listLowStock } from "@/modules/inventory";
import { getMaintenanceFigures } from "@/modules/maintenance";
import { getFleetFigures, getProjectYear, listProjects } from "@/modules/projects";
import { listTasks, summarizeTasksByProject } from "@/modules/tasks";
import { can, type AccessContext } from "@/server/policy/can";
import { dueLabel } from "@/domain/task-order";
import { DonutBreakdown, type BreakdownSlice } from "@/ui/charts";
import { MonthColumns, type MonthColumn } from "@/ui/dashboard-charts";
import { ActivityFeed, IconDisc, ProjectProgressRows, TaskAgenda, TrendChip, type DiscColor, type ProjectLine } from "@/ui/dashboard-widgets";
import { Grid, HStack, Link, Text, Token, VStack } from "@/ui/ds";
import { formatMoney, formatQuantity } from "@/ui/format";
import type { IconKey } from "@/ui/icons";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { AttentionList, RecordRows } from "@/ui/work-lists";

const OPEN = ["draft", "active", "on_hold", "pending_final_approval"];
// The board shows the first few; each panel's link opens the rest.
const PROJECT_ROWS = 3;
const AGENDA_ROWS = 4;
const ATTENTION_ROWS = 3;
const ACTIVITY_ROWS = 3;
const FINANCE_MONTHS = 6;
const CURRENCY = "TND";
// Three columns on wide screens, as in the mockup.
const THREE_UP = "xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)_minmax(0,1.1fr)]";
// The money row: the finance panel a little wider than the two lists.
const MONEY_ROW = "xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)]";
const PAIR = "lg:grid-cols-2";
// The financial overview: the chart, its two figures in a column beside it.
const CHART_AND_FIGURES = "grid-cols-[minmax(0,1fr)_auto]";

const amount = (value: string) => Number.parseFloat(value) || 0;

// "Today", the office home, laid out like the dashboard mockup, on one screen:
//   1. four headline cards (active projects, elevators, completed projects,
//      payments outstanding), each a door to its list;
//   2. project progress (donut) | projects under way | upcoming tasks;
//   3. financial overview | what needs you | recent activity.
// The detail (maintenance pipeline, receivables by lateness, team workload,
// fleet health, stages) is in the Projects, Maintenance, Finance and Fleet
// tabs. Every block appears only for someone allowed to read it; all figures
// come from the module that owns the data.
export async function OverviewBoard({ ctx }: { ctx: AccessContext }) {
  const { locale, t } = await getTranslator();
  const year = new Date().getUTCFullYear();
  const seesMaint = can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all");
  const seesStock = can(ctx, "inventory.manage");
  const seesMoney = can(ctx, "finance.view");
  const [{ projects, employees }, attention, activity, lowStock, money, cashflow, maint] = await Promise.all([
    getAdminDashboard(ctx),
    getAttention(ctx, locale),
    listRecentActivity(ctx, ACTIVITY_ROWS),
    seesStock ? listLowStock(ctx) : Promise.resolve([]),
    seesMoney ? getFinanceSummary(ctx) : null,
    seesMoney ? getMonthlyCashflow(ctx, 12) : null,
    seesMaint ? getMaintenanceFigures(ctx, 12) : null,
  ]);

  const seesProjects = projects !== null;
  const seesElevators = seesProjects || seesMaint;
  const noTasks: Awaited<ReturnType<typeof summarizeTasksByProject>> = {};
  const [allProjects, taskSummary, dueSoon, fleet, thisYear] = await Promise.all([
    seesProjects ? listProjects(ctx) : Promise.resolve([]),
    seesProjects ? summarizeTasksByProject(ctx) : Promise.resolve(noTasks),
    seesProjects ? listTasks(ctx, { view: "upcoming" }) : Promise.resolve([]),
    seesElevators ? getFleetFigures(ctx).catch(() => null) : Promise.resolve(null),
    can(ctx, "project.view_all") ? getProjectYear(ctx, year) : null,
  ]);

  const openProjects = allProjects.filter((project) => OPEN.includes(project.status));
  const canCreate = can(ctx, "project.create");

  if (!projects && !employees && !money && !maint && lowStock.length === 0 && attention.length === 0) {
    return <EmptyState title={t("dash.emptyRole.title")} description={t("dash.emptyRole.desc")} />;
  }

  const tnd = (value: string) => formatMoney(value, CURRENCY);
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

  // ── Fleet ──
  const fleetTotal = fleet?.total ?? 0;
  const outOfService = fleet?.byStatus.out_of_service ?? 0;
  const operational = fleet?.byStatus.operational ?? 0;

  // ── Money, month by month ──
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const monthShort = new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" });
  const monthLong = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  const months = (cashflow ?? []).map((m) => {
    const day = new Date(`${m.month}-01T00:00:00Z`);
    return { key: m.month, short: monthShort.format(day).replace(".", ""), long: monthLong.format(day), collected: amount(m.collected), collectedText: tnd(m.collected) };
  });
  const recent = months.slice(-FINANCE_MONTHS);
  const collectedColumns: MonthColumn[] = recent.map((m) => ({ key: m.key, short: m.short, long: m.long, values: [m.collected], texts: [m.collectedText] }));
  const collectedRecent = recent.reduce((sum, m) => sum + m.collected, 0);
  const hasMoneyMonths = recent.some((m) => m.collected > 0);
  const collectedChange =
    months.length >= 2 ? (
      <TrendChip compact current={months.at(-1)!.collected} previous={months.at(-2)!.collected} goodWhen="up" period={t("dash.trend.collectedVsLastMonth")} />
    ) : undefined;

  // ── Headline figures: four at most, the mockup's first ──
  const monthly = thisYear?.byMonth ?? [];
  const figures = [
    projects ? (
      <KpiCard
        key="projects"
        label={t("dash.kpi.activeProjects")}
        value={projects.active}
        note={projects.delayed > 0 ? t("dash.kpi.delayedNote", { count: projects.delayed }) : t("dash.kpi.noneDelayed")}
        tone={projects.delayed > 0 ? "error" : "default"}
        icon="projects"
        disc="blue"
        href="/admin/projects?status=active"
        trend={monthly.length > 1 ? { values: monthly.map((m) => m.started), label: t("dash.mock.startedTrend", { year }) } : undefined}
      />
    ) : null,
    fleet ? (
      <KpiCard
        key="elevators"
        label={t("dash.mock.totalElevators")}
        value={fleetTotal}
        note={outOfService > 0 ? t("today.kpi.fleetOut", { count: outOfService }) : t("dash.mock.inService", { count: operational })}
        tone={outOfService > 0 ? "error" : "default"}
        icon="elevators"
        disc="purple"
        href={outOfService > 0 ? "/admin/elevators?status=out_of_service" : "/admin/elevators"}
      />
    ) : null,
    projects ? (
      <KpiCard
        key="completed"
        label={t("dash.kpi.completedProjects")}
        value={projects.completed}
        note={t("dash.kpi.allTime")}
        icon="done"
        disc="green"
        href="/admin/projects?status=completed"
        trend={monthly.length > 1 ? { values: monthly.map((m) => m.completed), label: t("dash.mock.completedTrend", { year }) } : undefined}
      />
    ) : null,
    money ? (
      <KpiCard
        key="money"
        label={t("dash.mock.pendingPayments")}
        value={tnd(money.outstanding)}
        note={money.pastDueInvoices > 0 ? t("dash.kpi.overdueInvoices", { count: money.pastDueInvoices }) : t("dash.kpi.nothingOverdue")}
        tone={money.pastDueInvoices > 0 ? "error" : "default"}
        icon="finance"
        disc="orange"
        change={collectedChange}
        href="/admin/finance?tab=invoices"
        trend={hasMoneyMonths ? { values: months.map((m) => m.collected), label: t("board.kpi.collectedTrend") } : undefined}
      />
    ) : null,
    maint ? (
      <KpiCard
        key="maintenance"
        label={t("board.kpi.openRequests")}
        value={maint.open}
        icon="maintenance"
        disc="teal"
        href="/admin/maintenance?state=pending"
        trend={{ values: maint.intake.map((week) => week.count), label: t("board.kpi.intakeTrend") }}
      />
    ) : null,
    seesStock ? (
      <KpiCard
        key="stock"
        label={t("today.kpi.lowStock")}
        value={lowStock.length}
        note={lowStock.length > 0 ? t("today.kpi.lowStockNote") : t("today.kpi.lowStockNone")}
        tone={lowStock.length > 0 ? "warning" : "default"}
        icon="inventory"
        disc="red"
        href="/admin/inventory"
      />
    ) : null,
    employees ? <KpiCard key="people" label={t("dash.kpi.people")} value={employees.active} icon="employees" disc="teal" href="/admin/employees" /> : null,
  ]
    .filter(Boolean)
    .slice(0, 4);

  // ── Project progress: finished, on track, late, waiting, not started ──
  const completedProjects = projects?.completed ?? 0;
  const byState = (status: string) => openProjects.filter((project) => project.status === status && !project.delayed).length;
  const progressSlices: BreakdownSlice[] = [
    { key: "completed", label: statusLabel("completed", locale), value: completedProjects, tone: "green", href: "/admin/projects?status=completed" },
    { key: "on_track", label: t("dash.progress.onTrack"), value: byState("active"), tone: "blue", href: "/admin/projects?status=active" },
    { key: "delayed", label: t("dash.progress.delayed"), value: openProjects.filter((project) => project.delayed).length, tone: "red", href: "/admin/projects?late=1" },
    { key: "approval", label: statusLabel("pending_final_approval", locale), value: byState("pending_final_approval"), tone: "purple", href: "/admin/projects?status=pending_final_approval" },
    { key: "on_hold", label: statusLabel("on_hold", locale), value: byState("on_hold"), tone: "orange", href: "/admin/projects?status=on_hold" },
    { key: "draft", label: t("dash.progress.notStarted"), value: byState("draft"), tone: "gray", href: "/admin/projects?status=draft" },
  ].filter((slice) => slice.value > 0) as BreakdownSlice[];
  const progressTotal = completedProjects + openProjects.length;
  const today = new Date(new Date().toISOString().slice(0, 10));
  // Where a project stands, as the pill of its row.
  const stateOf = (status: string, late: boolean): ProjectLine["state"] =>
    late
      ? { label: t("dash.progress.delayed"), color: "red" }
      : status === "draft"
        ? { label: t("dash.progress.notStarted"), color: "gray" }
        : status === "on_hold"
          ? { label: statusLabel("on_hold", locale), color: "orange" }
          : status === "pending_final_approval"
            ? { label: statusLabel("pending_final_approval", locale), color: "blue" }
            : { label: t("dash.progress.onTrack"), color: "green" };
  // "3 h ago", worked out here so the server and the browser print the same.
  const relative = new Intl.RelativeTimeFormat(tag, { numeric: "auto", style: "short" });
  const now = new Date().getTime();
  const agoOf = (at: Date) => {
    const minutes = Math.round((now - at.getTime()) / 60_000);
    if (minutes < 60) return relative.format(-Math.max(minutes, 0), "minute");
    if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), "hour");
    return relative.format(-Math.round(minutes / (24 * 60)), "day");
  };

  const moneyFigures: { key: string; name: string; value: string; icon: IconKey; color: DiscColor; extra?: ReactNode }[] = money
    ? [
        { key: "collected", name: t("dash.mock.collectedMonths", { count: FINANCE_MONTHS }), value: tnd(collectedRecent.toFixed(3)), icon: "finance", color: "blue", extra: collectedChange },
        { key: "pending", name: t("dash.mock.pendingInvoices"), value: tnd(money.outstanding), icon: "reports", color: "orange" },
      ]
    : [];

  return (
    <>
      {/* 1. Headline figures */}
      {figures.length > 0 ? (
        <Grid columns={{ minWidth: 220, max: 4, repeat: "fit" }} gap={4}>
          {figures}
        </Grid>
      ) : null}

      {/* 2. Progress, projects under way, upcoming tasks */}
      {seesProjects ? (
        <Grid gap={4} align="stretch" className={THREE_UP}>
          <Panel dense title={t("dash.progress.title")} isRegion actions={<Link href="/admin/projects">{t("common.viewAll")}</Link>}>
            <DonutBreakdown
              label={t("dash.progress.title")}
              centerValue={`${pct(completedProjects, progressTotal)}%`}
              centerLabel={t("dash.progress.center")}
              slices={progressSlices}
              emptyLabel={t("dash.chart.noData")}
              size="sm"
            />
          </Panel>

          {openProjects.length === 0 ? (
            <Panel title={t("dash.mock.ongoing")}>
              <EmptyState
                compact
                title={t("dash.noProjectsTitle")}
                description={t("dash.noProjectsDesc")}
                actionLabel={canCreate ? t("dash.newProject") : undefined}
                actionHref="/admin/projects/new"
              />
            </Panel>
          ) : (
            <Panel dense isRegion title={t("dash.mock.ongoing")} actions={<Link href="/admin/projects?status=active">{t("common.viewAll")}</Link>}>
              <ProjectProgressRows
                label={t("dash.mock.ongoing")}
                projects={openProjects.slice(0, PROJECT_ROWS).map((project) => {
                  const tasks = taskSummary[project.id] ?? { total: 0, completed: 0 };
                  return {
                    id: project.id,
                    name: project.name,
                    detail: [project.customerName, project.stageLabel].filter(Boolean).join(" · "),
                    completed: tasks.completed,
                    total: tasks.total,
                    due: dueLabel(project.expectedEndDate, today, locale),
                    late: project.delayed,
                    state: stateOf(project.status, project.delayed),
                  };
                })}
              />
            </Panel>
          )}

          <Panel dense title={t("dash.agenda.title")} isRegion regionLabel={t("dash.agenda.title")} actions={<Link href="/admin/tasks?view=upcoming">{t("common.viewAll")}</Link>}>
            {dueSoon.length > 0 ? (
              <TaskAgenda label={t("dash.agenda.title")} tasks={dueSoon.slice(0, AGENDA_ROWS)} />
            ) : (
              <Text color="secondary">{t("dash.allCaughtUp")}</Text>
            )}
          </Panel>
        </Grid>
      ) : null}

      {/* 3. Financial overview, what needs you, recent activity */}
      <Grid gap={4} align="stretch" className={money ? MONEY_ROW : PAIR}>
        {money ? (
          <Panel dense title={t("dash.mock.financial")} isRegion actions={<Link href="/admin?view=finance">{t("common.viewAll")}</Link>}>
            <Grid gap={4} align="end" className={CHART_AND_FIGURES}>
              {hasMoneyMonths ? (
                <MonthColumns label={t("dash.mock.financial")} series={[{ label: t("board.cash.collected"), color: "blue" }]} months={collectedColumns} height={130} />
              ) : (
                <Text color="secondary">{t("board.cash.empty")}</Text>
              )}
              <VStack gap={4} className="pb-6">
                {moneyFigures.map((figure) => (
                  <HStack key={figure.key} gap={3} vAlign="center">
                    <IconDisc icon={figure.icon} color={figure.color} size={36} solid />
                    <VStack gap={0}>
                      <Text type="supporting" color="secondary">
                        {figure.name}
                      </Text>
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <Text weight="semibold" className="tabular-nums">
                          {figure.value}
                        </Text>
                        {figure.extra}
                      </HStack>
                    </VStack>
                  </HStack>
                ))}
              </VStack>
            </Grid>
          </Panel>
        ) : null}

        <Panel dense title={attention.length > 0 ? t("dash.needsYouCount", { count: attention.length }) : t("dash.needsYou")} isRegion regionLabel={t("dash.needsYou")}>
          {attention.length === 0 ? <Text color="secondary">{t("dash.allCaughtUp")}</Text> : <AttentionList compact items={attention.slice(0, ATTENTION_ROWS)} />}
        </Panel>

        <Panel dense title={t("dash.recentActivity")} isRegion>
          {activity.length > 0 ? (
            <ActivityFeed label={t("dash.recentActivity")} lines={activity.map((line) => ({ ...line, ago: agoOf(line.at) }))} />
          ) : (
            <Text color="secondary">{t("dash.mock.noActivity")}</Text>
          )}
        </Panel>
      </Grid>

      {/* Stock below minimum: an alert, shown only when there is one */}
      {lowStock.length > 0 ? (
        <Panel title={t("dash.lowStock", { count: lowStock.length })} isRegion regionLabel={t("nav.inventory")} actions={<Link href="/admin/inventory">{t("nav.inventory")}</Link>}>
          <RecordRows
            label={t("dash.lowStockHint")}
            rows={lowStock.slice(0, 6).map((item) => ({
              id: item.id,
              title: item.name,
              detail: (
                <Text type="supporting" color="secondary" className="tabular-nums">
                  {t("dash.onHandMin", { onHand: formatQuantity(item.onHand), min: formatQuantity(item.minQuantity), unit: item.unit })}
                </Text>
              ),
              end: <Token label={statusLabel("stock.low", locale)} color="red" size="sm" />,
            }))}
          />
        </Panel>
      ) : null}
    </>
  );
}
