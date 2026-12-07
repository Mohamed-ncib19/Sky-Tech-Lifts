import type { Metadata } from "next";
import { statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { listRecentActivity } from "@/modules/activity";
import { getAdminDashboard, getAttention } from "@/modules/dashboard";
import { getFinanceSummary } from "@/modules/finance";
import { requireArea } from "@/modules/identity/session";
import { listLowStock } from "@/modules/inventory";
import { listElevators, listProjects } from "@/modules/projects";
import { listTasks, summarizeTasksByProject } from "@/modules/tasks";
import { can } from "@/server/policy/can";
import { ActivityRows } from "@/ui/activity-rows";
import { DonutBreakdown, FinancePulseChart, HorizontalDistribution, type BreakdownSlice } from "@/ui/charts";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Badge, Button, Card, Grid, HStack, Link, ProgressBar, Text, Token, VStack } from "@/ui/ds";
import { formatMoney, formatQuantity, formatTodayHeading } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskProgress } from "@/ui/task-progress";
import { AttentionList, DueToken, TaskRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Today" };

const OPEN = ["draft", "active", "on_hold", "pending_final_approval"];

// The administration home: greeting + date, prioritized actions waiting for you,
// executive KPIs, visual pipeline/fleet/finance analytics, active projects, and activity.
export default async function AdminHomePage() {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const seesMaint = can(session.ctx, "maintenance.request.review") || can(session.ctx, "maintenance.view_all");
  const [{ projects, elevators, employees }, attention, activity, lowStock, money] = await Promise.all([
    getAdminDashboard(session.ctx),
    getAttention(session.ctx, locale),
    listRecentActivity(session.ctx, 8),
    listLowStock(session.ctx),
    can(session.ctx, "finance.view") ? getFinanceSummary(session.ctx) : null,
  ]);

  const seesProjects = projects !== null;
  const seesElevators = seesProjects || seesMaint;
  const noTasks: Awaited<ReturnType<typeof summarizeTasksByProject>> = {};

  const [allProjects, taskSummary, dueSoon, elevatorRows] = await Promise.all([
    seesProjects ? listProjects(session.ctx) : Promise.resolve([]),
    seesProjects ? summarizeTasksByProject(session.ctx) : Promise.resolve(noTasks),
    seesProjects ? listTasks(session.ctx, { view: "upcoming" }) : Promise.resolve([]),
    seesElevators ? listElevators(session.ctx).catch(() => []) : Promise.resolve([]),
  ]);

  const openProjects = allProjects.filter((project) => OPEN.includes(project.status));
  const canCreate = can(session.ctx, "project.create");
  const firstName = session.user.fullName.split(" ")[0];
  const todayStr = formatTodayHeading(new Date(), locale);

  if (!projects && !employees && !money && lowStock.length === 0 && attention.length === 0) {
    return (
      <Page title={t("greeting.hello", { name: firstName })} subtitle={`${todayStr} · ${t("greeting.adminSubtitle")}`}>
        <EmptyState title={t("dash.emptyRole.title")} description={t("dash.emptyRole.desc")} />
      </Page>
    );
  }

  // Categorize attention counts so the user sees what kind of work is waiting at a glance.
  const maintCount = attention.filter((a) => a.kind.startsWith("maintenance_")).length;
  const approvalCount = attention.filter((a) => a.kind === "completion_review" || a.kind === "task_review").length;
  const blockerCount = attention.filter((a) => a.kind === "task_blocked").length;
  const scheduleCount = attention.filter(
    (a) => a.kind === "task_unassigned" || a.kind === "project_without_chief" || a.kind === "project_late",
  ).length;

  // Stage breakdown for active/open projects
  const stageCounts = new Map<string, number>();
  for (const p of openProjects) {
    stageCounts.set(p.stageLabel, (stageCounts.get(p.stageLabel) ?? 0) + 1);
  }
  const stageSlices: BreakdownSlice[] = [...stageCounts.entries()].map(([stage, count]) => ({
    key: stage,
    label: stage,
    value: count,
    tone: "blue",
  }));

  // Aggregate task completion across visible projects
  let totalTasks = 0;
  let completedTasks = 0;
  for (const p of openProjects) {
    const s = taskSummary[p.id];
    if (s) {
      totalTasks += s.total;
      completedTasks += s.completed;
    }
  }
  const remainingTasks = Math.max(0, totalTasks - completedTasks);
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const taskSlices: BreakdownSlice[] = [
    { key: "done", label: statusLabel("completed", locale), value: completedTasks, tone: "green" },
    { key: "open", label: statusLabel("in_progress", locale), value: remainingTasks, tone: "blue" },
  ];

  // Elevator fleet health slices
  const fleetCounts = {
    operational: elevatorRows.filter((e) => e.status === "operational").length,
    installing: elevatorRows.filter((e) =>
      ["planned", "in_procurement", "manufacturing", "ready_for_delivery", "installation_in_progress"].includes(e.status),
    ).length,
    maintenance: elevatorRows.filter((e) => e.status === "under_maintenance").length,
    out: elevatorRows.filter((e) => e.status === "out_of_service").length,
  };
  const fleetSlices: BreakdownSlice[] = [
    { key: "operational", label: statusLabel("operational", locale), value: fleetCounts.operational, tone: "green" },
    { key: "installing", label: statusLabel("installation_in_progress", locale), value: fleetCounts.installing, tone: "blue" },
    { key: "maintenance", label: statusLabel("under_maintenance", locale), value: fleetCounts.maintenance, tone: "orange" },
    { key: "out", label: statusLabel("out_of_service", locale), value: fleetCounts.out, tone: "red" },
  ];

  return (
    <Page
      title={t("greeting.hello", { name: firstName })}
      subtitle={`${todayStr} · ${t("greeting.adminSubtitle")}`}
      actions={
        <HStack gap={2} wrap="wrap">
          {seesMaint ? <Button label={t("nav.maintenance")} href="/admin/maintenance" variant="secondary" /> : null}
          {canCreate ? <Button label={t("dash.newProject")} href="/admin/projects/new" variant="primary" /> : null}
        </HStack>
      }>
      {/* Top priority: what requires the user's decision right now */}
      <Panel
        title={attention.length > 0 ? t("dash.needsYouCount", { count: attention.length }) : t("dash.needsYou")}
        isRegion
        regionLabel={t("dash.needsYou")}
        actions={
          attention.length > 0 ? (
            <HStack gap={2} wrap="wrap">
              {maintCount > 0 ? <Token label={`${t("dash.category.maintenance")}: ${maintCount}`} color="orange" size="sm" /> : null}
              {approvalCount > 0 ? <Token label={`${t("dash.category.approvals")}: ${approvalCount}`} color="blue" size="sm" /> : null}
              {blockerCount > 0 ? <Token label={`${t("dash.category.blockers")}: ${blockerCount}`} color="red" size="sm" /> : null}
              {scheduleCount > 0 ? <Token label={`${t("dash.category.schedule")}: ${scheduleCount}`} color="gray" size="sm" /> : null}
            </HStack>
          ) : undefined
        }>
        {attention.length === 0 ? (
          <Text color="secondary">{t("dash.allCaughtUp")}</Text>
        ) : (
          <AttentionList items={attention} />
        )}
      </Panel>

      {/* Primary KPI strip: clickable tiles leading directly to filtered lists */}
      {projects && elevators ? (
        <Grid columns={{ minWidth: 200, max: 4, repeat: "fit" }} gap={4}>
          <KpiCard
            label={t("dash.kpi.activeProjects")}
            value={projects.active}
            note={projects.delayed > 0 ? t("dash.kpi.delayedNote", { count: projects.delayed }) : t("dash.kpi.noneDelayed")}
            tone={projects.delayed > 0 ? "warning" : "accent"}
            icon="projects"
            href="/admin/projects?status=active"
          />
          <KpiCard
            label={t("dash.kpi.completedProjects")}
            value={projects.completed}
            note={t("dash.kpi.allTime")}
            tone="success"
            icon="done"
            href="/admin/projects?status=completed"
          />
          <KpiCard
            label={t("dash.kpi.elevators")}
            value={elevators.total}
            note={t("dash.kpi.installingNote", { count: elevators.installing })}
            tone={fleetCounts.out > 0 ? "error" : "default"}
            icon="elevators"
            href="/admin/elevators"
          />
          {employees ? (
            <KpiCard
              label={t("dash.kpi.people")}
              value={employees.active}
              note={employees.invited > 0 ? t("dash.kpi.invitedNote", { count: employees.invited }) : t("dash.kpi.activeAccounts")}
              icon="employees"
              href="/admin/employees"
            />
          ) : null}
        </Grid>
      ) : null}

      {/* Finance KPIs when the user holds finance rights */}
      {money ? (
        <Grid columns={{ minWidth: 200, max: 3, repeat: "fit" }} gap={4}>
          <KpiCard
            label={t("dash.kpi.receivables")}
            value={formatMoney(money.outstanding, "TND")}
            note={money.pastDueInvoices > 0 ? t("dash.kpi.overdueInvoices", { count: money.pastDueInvoices }) : t("dash.kpi.nothingOverdue")}
            tone={money.pastDueInvoices > 0 ? "error" : "accent"}
            icon="finance"
            href="/admin/finance"
          />
          <KpiCard
            label={t("dash.kpi.collected")}
            value={formatMoney(money.received, "TND")}
            note={t("dash.kpi.ofInvoiced", { amount: formatMoney(money.invoiced, "TND") })}
            tone="success"
            icon="done"
            href="/admin/finance"
          />
          <KpiCard
            label={t("dash.kpi.expenses")}
            value={formatMoney(money.expenses, "TND")}
            note={t("dash.kpi.unpaidExpenses", { amount: formatMoney(money.expensesUnpaid, "TND") })}
            tone="default"
            icon="reports"
            href="/admin/finance?tab=expenses"
          />
        </Grid>
      ) : null}

      {/* Visual Analytics Grid */}
      {seesProjects || seesElevators || money ? (
        <Grid columns={{ minWidth: 320, max: 3, repeat: "fit" }} gap={4} align="start">
          {seesProjects ? (
            <Panel
              title={t("dash.chart.pipeline")}
              subtitle={t("dash.chart.pipelineHint")}
              actions={<Link href="/admin/tasks?tab=figures">{t("common.viewAll")}</Link>}>
              <VStack gap={5}>
                <DonutBreakdown
                  label={t("dash.chart.taskCompletion")}
                  centerValue={`${completionPct}%`}
                  centerLabel={t("dash.chart.taskCompletion")}
                  slices={taskSlices}
                  emptyLabel={t("dash.chart.noData")}
                />
                {stageSlices.length > 0 ? (
                  <HorizontalDistribution items={stageSlices} emptyLabel={t("dash.chart.noData")} />
                ) : null}
              </VStack>
            </Panel>
          ) : null}

          {seesElevators ? (
            <Panel
              title={t("dash.chart.fleetHealth")}
              subtitle={t("dash.chart.fleetHint")}
              actions={<Link href="/admin/elevators">{t("common.viewAll")}</Link>}>
              <DonutBreakdown
                label={t("dash.chart.fleetHealth")}
                centerValue={elevatorRows.length}
                centerLabel={t("col.elevators")}
                slices={fleetSlices}
                emptyLabel={t("dash.chart.noData")}
              />
            </Panel>
          ) : null}

          {money ? (
            <Panel
              title={t("dash.chart.financialPulse")}
              subtitle={t("dash.chart.financialHint")}
              actions={<Link href="/admin/finance">{t("common.open")}</Link>}>
              <FinancePulseChart
                invoicedLabel={t("dash.chart.invoiced")}
                collectedLabel={t("dash.chart.collected")}
                outstandingLabel={t("dash.chart.outstanding")}
                expensesLabel={t("dash.chart.expenses")}
                collectionRateLabel={t("dash.chart.collectionRate")}
                invoicedText={formatMoney(money.invoiced, "TND")}
                collectedText={formatMoney(money.received, "TND")}
                outstandingText={formatMoney(money.outstanding, "TND")}
                expensesText={formatMoney(money.expenses, "TND")}
                invoicedNum={Number.parseFloat(money.invoiced) || 0}
                collectedNum={Number.parseFloat(money.received) || 0}
                outstandingNum={Number.parseFloat(money.outstanding) || 0}
                expensesNum={Number.parseFloat(money.expenses) || 0}
              />
            </Panel>
          ) : null}
        </Grid>
      ) : null}

      {/* Low Stock Structured Alert Cards */}
      {lowStock.length > 0 ? (
        <Panel
          title={t("dash.lowStock", { count: lowStock.length })}
          subtitle={t("dash.lowStockHint")}
          isRegion
          regionLabel={t("nav.inventory")}
          actions={<Link href="/admin/inventory">{t("nav.inventory")}</Link>}>
          <Grid columns={{ minWidth: 220, max: 4, repeat: "fit" }} gap={3}>
            {lowStock.slice(0, 8).map((item) => {
              const onHand = Number.parseFloat(item.onHand) || 0;
              const min = Math.max(1, Number.parseFloat(item.minQuantity) || 1);
              return (
                <Card key={item.id} variant="muted" padding={3}>
                  <VStack gap={2}>
                    <HStack hAlign="between" vAlign="center" gap={2}>
                      <Text weight="semibold">{item.name}</Text>
                      <Badge label={formatQuantity(item.onHand)} variant="red" />
                    </HStack>
                    <ProgressBar label={item.name} isLabelHidden value={onHand} max={min} variant="error" />
                    <Text type="supporting" color="secondary" className="tabular-nums">
                      {t("dash.onHandMin", {
                        onHand: formatQuantity(item.onHand),
                        min: formatQuantity(item.minQuantity),
                        unit: item.unit,
                      })}
                    </Text>
                  </VStack>
                </Card>
              );
            })}
          </Grid>
        </Panel>
      ) : null}

      {/* Projects under way */}
      {seesProjects ? (
        <VStack gap={3}>
          <HStack hAlign="between" vAlign="center" gap={2}>
            <Text type="large" weight="semibold">
              {t("dash.projectsUnderWay")}
            </Text>
            <Link href="/admin/projects">{t("dash.allProjects")}</Link>
          </HStack>
          {openProjects.length === 0 ? (
            <EmptyState
              compact
              title={t("dash.noProjectsTitle")}
              description={t("dash.noProjectsDesc")}
              actionLabel={canCreate ? t("dash.newProject") : undefined}
              actionHref="/admin/projects/new"
            />
          ) : (
            <TableRegion label={t("dash.projectsUnderWay")}>
              <DataTable
                label={t("dash.projectsUnderWay")}
                columns={[
                  { key: "project", header: t("col.project"), minWidth: 220, grow: 2 },
                  { key: "chief", header: t("col.chief"), minWidth: 140 },
                  { key: "progress", header: t("col.tasks"), minWidth: 170, grow: 1.5 },
                  { key: "state", header: t("col.status"), minWidth: 165, grow: 1.2 },
                  { key: "due", header: t("col.due"), minWidth: 130 },
                ]}
                rows={openProjects.map((project) => {
                  const tasks = taskSummary[project.id] ?? { total: 0, completed: 0 };
                  return {
                    id: project.id,
                    cells: {
                      project: (
                        <VStack gap={0}>
                          <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>
                          <Text type="supporting" color="secondary">
                            {project.customerName}
                          </Text>
                        </VStack>
                      ),
                      chief: project.chiefName ?? <Text color="secondary">{t("common.unassigned")}</Text>,
                      progress: <TaskProgress label={`${project.name}`} completed={tasks.completed} total={tasks.total} />,
                      state: <StatusBadge status={project.status} />,
                      due: <DueToken date={project.expectedEndDate} overdue={project.delayed} />,
                    },
                  };
                })}
              />
            </TableRegion>
          )}
        </VStack>
      ) : null}

      {/* Deadlines & Recent Activity */}
      {dueSoon.length > 0 || activity.length > 0 ? (
        <Grid columns={{ minWidth: 380, max: 2, repeat: "fit" }} gap={6}>
          {dueSoon.length > 0 ? (
            <Panel
              title={t("dash.dueThisWeek", { count: dueSoon.length })}
              isRegion
              regionLabel={t("dash.dueThisWeek", { count: dueSoon.length })}
              actions={<Link href="/admin/tasks?view=upcoming">{t("common.viewAll")}</Link>}>
              <TaskRows label={t("dash.dueThisWeek", { count: dueSoon.length })} tasks={dueSoon.slice(0, 5)} area="admin" showAssignee />
            </Panel>
          ) : null}

          {activity.length > 0 ? (
            <Panel title={t("dash.recentActivity")} isRegion>
              <ActivityRows label={t("dash.recentActivity")} lines={activity} showProject />
            </Panel>
          ) : null}
        </Grid>
      ) : null}
    </Page>
  );
}
