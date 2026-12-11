import { elevatorTypeLabel, statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getProjectYear, listProjects, listProjectsNeedingAttention } from "@/modules/projects";
import { can, type AccessContext } from "@/server/policy/can";
import { DonutBreakdown, HorizontalDistribution, type BreakdownSlice } from "@/ui/charts";
import { BarList, MonthColumns } from "@/ui/dashboard-charts";
import { Grid, Link, Text, VStack } from "@/ui/ds";
import { formatDate, formatMoney } from "@/ui/format";
import { KpiCard, Panel } from "@/ui/kpi";
import { RecordRows } from "@/ui/work-lists";
import { KPI_COLUMNS, MAIN_AND_SIDE, THREE_COLUMNS, monthNames } from "./shared";

const OPEN = ["draft", "active", "on_hold", "pending_final_approval"];
const LIST_ROWS = 8;

// Projects in figures, for one year: how many started and finished each
// month, where the open ones stand, what was sold (elevators by type, by
// maker), and the projects that are late or have no chief. Each figure opens
// the list behind it. Needs "project.view_all" (checked by the services).
export async function ProjectsBoard({ ctx, year }: { ctx: AccessContext; year: number }) {
  const { locale, t } = await getTranslator();
  const [figures, projects, attention] = await Promise.all([getProjectYear(ctx, year), listProjects(ctx), listProjectsNeedingAttention(ctx)]);
  const seesMoney = can(ctx, "project.create") || can(ctx, "finance.view");
  const open = projects.filter((project) => OPEN.includes(project.status));
  const late = open.filter((project) => project.delayed);
  const byStatus = (status: string) => projects.filter((project) => project.status === status && !project.delayed).length;

  const stateSlices: BreakdownSlice[] = [
    { key: "active", label: t("dash.progress.onTrack"), value: byStatus("active"), tone: "blue", href: "/admin/projects?status=active" },
    { key: "late", label: t("dash.progress.delayed"), value: late.length, tone: "red", href: "/admin/projects?late=1" },
    { key: "approval", label: statusLabel("pending_final_approval", locale), value: byStatus("pending_final_approval"), tone: "purple", href: "/admin/projects?status=pending_final_approval" },
    { key: "on_hold", label: statusLabel("on_hold", locale), value: byStatus("on_hold"), tone: "orange", href: "/admin/projects?status=on_hold" },
    { key: "draft", label: t("dash.progress.notStarted"), value: byStatus("draft"), tone: "gray", href: "/admin/projects?status=draft" },
    { key: "completed", label: statusLabel("completed", locale), value: byStatus("completed"), tone: "green", href: "/admin/projects?status=completed" },
  ];

  const stages = new Map<string, { label: string; count: number }>();
  for (const project of open) {
    const entry = stages.get(project.stageId) ?? { label: project.stageLabel, count: 0 };
    entry.count += 1;
    stages.set(project.stageId, entry);
  }

  const names = monthNames(year, locale);
  const months = figures.byMonth.map((row) => ({ ...names[row.month - 1], values: [row.started, row.completed] }));
  const anyMonth = months.some((month) => month.values.some((value) => value > 0));

  return (
    <>
      <Grid columns={KPI_COLUMNS} gap={4}>
        <KpiCard
          label={t("stats.proj.started", { year })}
          value={figures.projectsStarted}
          note={seesMoney ? t("stats.proj.signed", { value: formatMoney(figures.contractValue, "TND") }) : undefined}
          icon="projects"
          disc="blue"
          href="/admin/projects"
        />
        <KpiCard label={t("stats.proj.completed", { year })} value={figures.projectsCompleted} icon="done" disc="green" href="/admin/projects?status=completed" />
        <KpiCard
          label={t("stats.proj.openNow")}
          value={open.length}
          note={late.length > 0 ? t("dash.kpi.delayedNote", { count: late.length }) : t("dash.kpi.noneDelayed")}
          tone={late.length > 0 ? "error" : "default"}
          icon="today"
          disc={late.length > 0 ? "red" : "teal"}
          href={late.length > 0 ? "/admin/projects?late=1" : "/admin/projects?status=active"}
        />
        <KpiCard label={t("stats.proj.elevatorsSold", { year })} value={figures.elevatorsSold} icon="elevators" disc="purple" href="/admin/elevators" />
      </Grid>

      <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
        <Panel title={t("stats.proj.perMonth", { year })} subtitle={t("stats.proj.perMonthHint")} isRegion>
          {anyMonth ? (
            <MonthColumns
              grouped
              label={t("stats.proj.perMonth", { year })}
              series={[
                { label: t("stats.proj.seriesStarted"), color: "blue" },
                { label: t("stats.proj.seriesCompleted"), color: "green" },
              ]}
              months={months}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.proj.byState")} subtitle={t("stats.proj.byStateHint")} isRegion actions={<Link href="/admin/projects">{t("common.viewAll")}</Link>}>
          <DonutBreakdown
            label={t("stats.proj.byState")}
            centerValue={projects.length}
            centerLabel={t("stats.proj.projects")}
            slices={stateSlices.filter((slice) => slice.value > 0)}
            emptyLabel={t("dash.chart.noData")}
          />
        </Panel>
      </Grid>

      <Grid columns={THREE_COLUMNS} gap={5} align="start">
        <Panel title={t("today.byStage")} subtitle={t("stats.proj.byStageHint")} isRegion>
          <HorizontalDistribution
            items={[...stages.entries()].map(([stageId, { label, count }]) => ({ key: stageId, label, value: count, tone: "blue", href: `/admin/projects?stage=${stageId}&open=1` }))}
            emptyLabel={t("dash.chart.noData")}
          />
        </Panel>
        <Panel title={t("stats.proj.byType", { year })} subtitle={t("stats.proj.byTypeHint")} isRegion>
          {figures.byType.length > 0 ? (
            <BarList
              label={t("stats.proj.byType", { year })}
              color="teal"
              rows={figures.byType.map((row) => ({
                key: row.type ?? "none",
                label: elevatorTypeLabel(row.type, locale) ?? t("elevator.typeNotSet"),
                value: row.count,
                href: row.type ? `/admin/elevators?type=${row.type}` : undefined,
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.proj.byMaker", { year })} isRegion>
          {figures.byMaker.length > 0 ? (
            <BarList
              label={t("stats.proj.byMaker", { year })}
              color="neutral"
              rows={figures.byMaker.map((row, i) => ({
                key: `${row.maker}-${row.model}-${i}`,
                label: [row.maker, row.model].filter(Boolean).join(" ") || t("stats.proj.makerNotSet"),
                value: row.count,
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
      </Grid>

      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
        <Panel
          title={t("stats.proj.lateList", { count: attention.late.length })}
          isRegion
          actions={attention.late.length > 0 ? <Link href="/admin/projects?late=1">{t("common.viewAll")}</Link> : undefined}>
          {attention.late.length === 0 ? (
            <Text color="secondary">{t("dash.kpi.noneDelayed")}</Text>
          ) : (
            <RecordRows
              label={t("stats.proj.lateList", { count: attention.late.length })}
              rows={attention.late.slice(0, LIST_ROWS).map((project) => ({
                id: project.id,
                href: `/admin/projects/${project.id}`,
                title: project.name,
                detail: (
                  <VStack gap={0.5}>
                    <Text type="supporting" color="secondary">
                      {project.customerName}
                    </Text>
                    {project.expectedEndDate ? (
                      <Text type="supporting" color="secondary">
                        {t("stats.proj.dueOn", { date: formatDate(project.expectedEndDate, locale) })}
                      </Text>
                    ) : null}
                  </VStack>
                ),
              }))}
            />
          )}
        </Panel>
        <Panel title={t("stats.proj.noChief", { count: attention.withoutChief.length })} isRegion>
          {attention.withoutChief.length === 0 ? (
            <Text color="secondary">{t("stats.proj.allHaveChief")}</Text>
          ) : (
            <RecordRows
              label={t("stats.proj.noChief", { count: attention.withoutChief.length })}
              rows={attention.withoutChief.slice(0, LIST_ROWS).map((project) => ({
                id: project.id,
                href: `/admin/projects/${project.id}`,
                title: project.name,
                detail: (
                  <Text type="supporting" color="secondary">
                    {project.customerName}
                  </Text>
                ),
              }))}
            />
          )}
        </Panel>
      </Grid>
    </>
  );
}
