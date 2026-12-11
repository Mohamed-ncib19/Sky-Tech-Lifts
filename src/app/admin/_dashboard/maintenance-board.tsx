import { categoryLabel, elevatorTypeLabel, priorityLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getMaintenanceFigures, getMaintenanceYear } from "@/modules/maintenance";
import type { AccessContext } from "@/server/policy/can";
import { BarList, MonthColumns, SegmentedBar, type Segment } from "@/ui/dashboard-charts";
import { Grid, Link, Text, Token, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { KpiCard, Panel } from "@/ui/kpi";
import { RecordRows } from "@/ui/work-lists";
import { KPI_COLUMNS, MAIN_AND_SIDE, monthNames, monthRange, yearRange } from "./shared";

const FAULTY_ROWS = 10;

// Maintenance in figures, for one year: requests per month (faults and
// planned visits), by kind, where the open ones stand, how urgent they are,
// the weekly intake, and the elevators that broke down most. Each figure
// opens the list behind it. Needs "maintenance.request.review" or
// "maintenance.view_all" (checked by the services).
export async function MaintenanceBoard({ ctx, year }: { ctx: AccessContext; year: number }) {
  const { locale, t } = await getTranslator();
  const [figures, now] = await Promise.all([getMaintenanceYear(ctx, year), getMaintenanceFigures(ctx, 12)]);
  const range = yearRange(year);
  const inYear = (extra: string) => `/admin/maintenance?${extra}from=${range.from}&to=${range.to}`;

  const names = monthNames(year, locale);
  const months = figures.byMonth.map((row) => {
    const { from, to } = monthRange(year, row.month);
    return { ...names[row.month - 1], values: [row.faults, row.planned], href: `/admin/maintenance?from=${from}&to=${to}` };
  });
  const anyMonth = months.some((month) => month.values.some((value) => value > 0));

  const weekFormat = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const weeks = now.intake.map((week) => {
    const day = weekFormat.format(week.weekOf).replace(".", "");
    const sunday = new Date(week.weekOf.getTime() + 6 * 86_400_000);
    const iso = (date: Date) => date.toISOString().slice(0, 10);
    return {
      key: iso(week.weekOf),
      short: day,
      long: t("stats.maint.weekOf", { date: formatDate(week.weekOf, locale) }),
      values: [week.count],
      href: `/admin/maintenance?from=${iso(week.weekOf)}&to=${iso(sunday)}`,
    };
  });

  const pipeline = [
    { key: "pending", label: t("filter.reqPending"), value: now.byState.pending, href: "/admin/maintenance?state=pending", color: "orange" as const },
    { key: "approved", label: t("filter.reqApproved"), value: now.byState.approved, href: "/admin/maintenance?state=approved" },
    { key: "scheduled", label: t("filter.reqScheduled"), value: now.byState.scheduled, href: "/admin/maintenance?state=scheduled" },
    { key: "assigned", label: t("filter.reqAssigned"), value: now.byState.assigned, href: "/admin/maintenance?state=assigned" },
  ];
  const urgent = (now.openByUrgency.high ?? 0) + (now.openByUrgency.emergency ?? 0);
  const urgencySegments: Segment[] = [
    { key: "emergency", label: priorityLabel("emergency", locale), value: now.openByUrgency.emergency ?? 0, color: "sev3" },
    { key: "high", label: priorityLabel("high", locale), value: now.openByUrgency.high ?? 0, color: "sev2" },
    { key: "normal", label: priorityLabel("normal", locale), value: now.openByUrgency.normal ?? 0, color: "blue" },
    { key: "low", label: priorityLabel("low", locale), value: now.openByUrgency.low ?? 0, color: "sev0" },
  ];
  const planned = figures.requests - figures.faults;

  return (
    <>
      <Grid columns={KPI_COLUMNS} gap={4}>
        <KpiCard
          label={t("stats.maint.requests", { year })}
          value={figures.requests}
          note={t("stats.maint.plannedNote", { count: planned })}
          icon="maintenance"
          disc="blue"
          href={inYear("")}
        />
        <KpiCard
          label={t("stats.maint.faults", { year })}
          value={figures.faults}
          note={t("stats.maint.faultyElevators", { count: figures.faultyElevators.length })}
          tone={figures.faults > 0 ? "warning" : "default"}
          icon="problem"
          disc="red"
          href={inYear("")}
        />
        <KpiCard label={t("stats.maint.visitsDone", { year })} value={figures.visitsCompleted} icon="done" disc="green" href="/admin/maintenance?state=completed" />
        <KpiCard
          label={t("board.kpi.openRequests")}
          value={now.open}
          note={urgent > 0 ? t("board.kpi.urgentNote", { count: urgent }) : t("board.kpi.noUrgent")}
          tone={urgent > 0 ? "warning" : "default"}
          icon="today"
          disc="orange"
          href="/admin/maintenance?state=pending"
          trend={{ values: now.intake.map((week) => week.count), label: t("board.kpi.intakeTrend") }}
        />
      </Grid>

      <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
        <Panel title={t("stats.maint.perMonth", { year })} subtitle={t("stats.maint.perMonthHint")} isRegion>
          {anyMonth ? (
            <MonthColumns
              label={t("stats.maint.perMonth", { year })}
              series={[
                { label: t("stats.maint.seriesFaults"), color: "red" },
                { label: t("stats.maint.seriesPlanned"), color: "teal" },
              ]}
              months={months}
              totalLabel={t("stats.maint.total")}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.maint.byCategory", { year })} subtitle={t("stats.maint.byCategoryHint")} isRegion>
          {figures.byCategory.length > 0 ? (
            <BarList
              label={t("stats.maint.byCategory", { year })}
              rows={figures.byCategory.map((row) => ({
                key: row.category,
                label: categoryLabel(row.category, locale),
                value: row.count,
                href: inYear(`category=${row.category}&`),
              }))}
            />
          ) : (
            <Text color="secondary">{t("stats.noneThisYear")}</Text>
          )}
        </Panel>
      </Grid>

      <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
        <Panel title={t("stats.maint.intake")} subtitle={t("stats.maint.intakeHint")} isRegion>
          <MonthColumns label={t("stats.maint.intake")} series={[{ label: t("stats.maint.seriesRequests"), color: "blue" }]} months={weeks} />
        </Panel>
        <Panel title={t("board.pipe.title")} subtitle={t("board.pipe.subtitle")} isRegion actions={<Link href="/admin/maintenance">{t("common.viewAll")}</Link>}>
          <BarList rows={pipeline} label={t("board.pipe.title")} />
          <VStack gap={2}>
            <Text type="supporting" weight="semibold">
              {t("board.pipe.urgency")}
            </Text>
            {now.open > 0 ? (
              <SegmentedBar segments={urgencySegments} label={t("board.pipe.urgency")} />
            ) : (
              <Text type="supporting" color="secondary">
                {t("board.pipe.noneOpen")}
              </Text>
            )}
          </VStack>
        </Panel>
      </Grid>

      <Panel title={t("stats.maint.faultyTitle", { year })} subtitle={t("stats.maint.faultyHint")} isRegion>
        {figures.faultyElevators.length === 0 ? (
          <Text color="secondary">{t("stats.maint.noFaults")}</Text>
        ) : (
          <RecordRows
            label={t("stats.maint.faultyTitle", { year })}
            rows={figures.faultyElevators.slice(0, FAULTY_ROWS).map((row) => ({
              id: row.elevatorId,
              href: `/admin/elevators/${row.elevatorId}`,
              title: [row.reference, elevatorTypeLabel(row.type, locale), row.manufacturer].filter(Boolean).join(" · "),
              detail: (
                <VStack gap={0.5}>
                  <Text type="supporting" color="secondary">
                    {`${row.customer} · ${row.building}`}
                  </Text>
                  <Text type="supporting" color="secondary">
                    {[
                      row.categories.map((entry) => `${categoryLabel(entry.category, locale)} ×${entry.count}`).join(", "),
                      row.last ? t("stats.maint.lastOn", { date: formatDate(row.last, locale) }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </VStack>
              ),
              end: <Token label={t("stats.maint.faultCount", { count: row.faults })} color={row.faults >= 3 ? "red" : "orange"} size="sm" />,
            }))}
          />
        )}
      </Panel>
    </>
  );
}
