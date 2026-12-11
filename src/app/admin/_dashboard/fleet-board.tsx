import { elevatorTypeLabel, statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getEmployeeFigures } from "@/modules/identity";
import { listLowStock } from "@/modules/inventory";
import { ELEVATOR_STATUSES, getFleetFigures } from "@/modules/projects";
import { getTaskStatistics } from "@/modules/tasks";
import { can, type AccessContext } from "@/server/policy/can";
import { DonutBreakdown, HorizontalDistribution, type BreakdownSlice } from "@/ui/charts";
import { BarList, Legend, StackedBarList } from "@/ui/dashboard-charts";
import { Grid, Link, ProgressBar, Text, Token, VStack } from "@/ui/ds";
import { formatQuantity } from "@/ui/format";
import { KpiCard, Panel } from "@/ui/kpi";
import { RecordRows } from "@/ui/work-lists";
import { KPI_COLUMNS, MAIN_AND_SIDE, THREE_COLUMNS } from "./shared";

const BEFORE_INSTALLING = ["planned", "in_procurement", "manufacturing", "ready_for_delivery"];
const ROWS = 8;

// The installed base and the people, as they stand today: elevators by state,
// type and customer; how available the fleet in service is; who carries the
// open work; what stock runs low. Each figure opens the list behind it.
// Sections appear only for someone allowed to read them (the services check).
export async function FleetBoard({ ctx }: { ctx: AccessContext }) {
  const { locale, t } = await getTranslator();
  const seesProjects = can(ctx, "project.view_all");
  const [fleet, workload, employees, lowStock] = await Promise.all([
    getFleetFigures(ctx),
    seesProjects ? getTaskStatistics(ctx) : null,
    getEmployeeFigures(ctx),
    can(ctx, "inventory.manage") ? listLowStock(ctx) : Promise.resolve([]),
  ]);
  const count = (status: string) => fleet.byStatus[status] ?? 0;
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const operational = count("operational");
  const underMaintenance = count("under_maintenance");
  const outOfService = count("out_of_service");
  const beforeInstalling = BEFORE_INSTALLING.reduce((sum, status) => sum + count(status), 0);
  const inService = operational + underMaintenance + outOfService;
  const availability = pct(operational, inService);

  const stateSlices: BreakdownSlice[] = [
    { key: "operational", label: statusLabel("operational", locale), value: operational, tone: "green", href: "/admin/elevators?status=operational" },
    { key: "under_maintenance", label: statusLabel("under_maintenance", locale), value: underMaintenance, tone: "orange", href: "/admin/elevators?status=under_maintenance" },
    { key: "out_of_service", label: statusLabel("out_of_service", locale), value: outOfService, tone: "red", href: "/admin/elevators?status=out_of_service" },
    {
      key: "installing",
      label: statusLabel("installation_in_progress", locale),
      value: count("installation_in_progress"),
      tone: "blue",
      href: "/admin/elevators?status=installation_in_progress",
    },
    { key: "before", label: t("stats.fleet.beforeInstalling"), value: beforeInstalling, tone: "gray" },
  ];

  const team = (workload?.byPerson ?? []).filter((person) => person.open > 0).sort((a, b) => b.open - a.open || b.overdue - a.overdue);
  const doneTotal = (workload?.byPerson ?? []).reduce((sum, person) => sum + person.completed, 0);

  return (
    <>
      <Grid columns={KPI_COLUMNS} gap={4}>
        <KpiCard
          label={t("stats.fleet.total")}
          value={fleet.total}
          note={t("stats.fleet.totalNote", { inService, building: beforeInstalling + count("installation_in_progress") })}
          icon="elevators"
          disc="blue"
          href="/admin/elevators"
        />
        <KpiCard
          label={t("board.kpi.fleetAvail")}
          value={`${availability}%`}
          note={t("board.kpi.fleetAvailNote", { inService: operational, total: inService })}
          icon="done"
          disc="green"
          href="/admin/elevators?status=operational"
          footer={
            inService > 0 ? (
              <ProgressBar
                label={t("board.kpi.fleetAvailNote", { inService: operational, total: inService })}
                isLabelHidden
                value={operational}
                max={inService}
                variant={availability < 90 ? "warning" : "success"}
              />
            ) : undefined
          }
        />
        <KpiCard
          label={statusLabel("under_maintenance", locale)}
          value={underMaintenance}
          icon="maintenance"
          disc="orange"
          tone={underMaintenance > 0 ? "warning" : "default"}
          href="/admin/elevators?status=under_maintenance"
        />
        <KpiCard
          label={statusLabel("out_of_service", locale)}
          value={outOfService}
          icon="blocked"
          disc="red"
          tone={outOfService > 0 ? "error" : "default"}
          href="/admin/elevators?status=out_of_service"
        />
      </Grid>

      <Grid columns={THREE_COLUMNS} gap={5} align="start">
        <Panel title={t("stats.fleet.byState")} subtitle={t("stats.fleet.byStateHint")} isRegion actions={<Link href="/admin/elevators">{t("common.viewAll")}</Link>}>
          <DonutBreakdown
            label={t("stats.fleet.byState")}
            centerValue={fleet.total}
            centerLabel={t("stats.fleet.elevators")}
            slices={stateSlices.filter((slice) => slice.value > 0)}
            emptyLabel={t("dash.chart.noData")}
          />
        </Panel>
        <Panel title={t("stats.fleet.byType")} subtitle={t("stats.fleet.byTypeHint")} isRegion>
          {fleet.byType.length > 0 ? (
            <BarList
              label={t("stats.fleet.byType")}
              color="teal"
              rows={fleet.byType.map((row) => ({
                key: row.type ?? "none",
                label: elevatorTypeLabel(row.type, locale) ?? t("elevator.typeNotSet"),
                value: row.count,
                href: row.type ? `/admin/elevators?type=${row.type}` : undefined,
              }))}
            />
          ) : (
            <Text color="secondary">{t("dash.chart.noData")}</Text>
          )}
        </Panel>
        <Panel title={t("stats.fleet.byCustomer")} subtitle={t("stats.fleet.byCustomerHint")} isRegion>
          {fleet.byCustomer.length > 0 ? (
            <BarList
              label={t("stats.fleet.byCustomer")}
              rows={fleet.byCustomer.slice(0, ROWS).map((row) => ({ key: row.id, label: row.name, value: row.count, href: `/admin/customers/${row.id}` }))}
            />
          ) : (
            <Text color="secondary">{t("dash.chart.noData")}</Text>
          )}
        </Panel>
      </Grid>

      <Panel title={t("stats.fleet.everyState")} subtitle={t("stats.fleet.everyStateHint")} isRegion>
        <HorizontalDistribution
          items={ELEVATOR_STATUSES.map((status) => ({
            key: status,
            label: statusLabel(status, locale),
            value: count(status),
            tone: status === "operational" ? "green" : status === "out_of_service" ? "red" : status === "under_maintenance" ? "orange" : "blue",
            href: `/admin/elevators?status=${status}`,
          }))}
          emptyLabel={t("dash.chart.noData")}
        />
      </Panel>

      {workload || employees || lowStock.length > 0 ? (
        <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
          {workload ? (
            <Panel
              title={t("board.team.title")}
              subtitle={t("stats.fleet.teamHint", { done: doneTotal })}
              isRegion
              actions={<Link href="/admin/tasks?tab=figures">{t("common.viewAll")}</Link>}>
              {team.length === 0 ? (
                <Text color="secondary">{t("board.team.none")}</Text>
              ) : (
                <StackedBarList
                  label={t("board.team.title")}
                  legend={
                    <Legend
                      items={[
                        { label: t("board.team.onTime"), color: "blue" },
                        { label: t("board.team.late"), color: "red" },
                      ]}
                    />
                  }
                  rows={team.slice(0, ROWS * 2).map((person) => ({
                    key: person.id ?? "nobody",
                    label: person.name ?? t("board.team.unassigned"),
                    href: person.id ? `/admin/tasks?person=${person.id}` : undefined,
                    detail: t("board.team.row", { open: person.open, late: person.overdue }),
                    parts: [
                      { key: "ontime", label: t("board.team.onTime"), value: Math.max(0, person.open - person.overdue), color: "blue" },
                      { key: "late", label: t("board.team.late"), value: person.overdue, color: "red" },
                    ],
                  }))}
                />
              )}
            </Panel>
          ) : null}
          <VStack gap={5}>
            {employees ? (
              <Panel title={t("dash.kpi.people")} isRegion actions={<Link href="/admin/employees">{t("common.viewAll")}</Link>}>
                <BarList
                  label={t("dash.kpi.people")}
                  color="neutral"
                  rows={[
                    { key: "active", label: statusLabel("active", locale), value: employees.active, color: "green" },
                    { key: "invited", label: statusLabel("invited", locale), value: employees.invited },
                    { key: "deactivated", label: statusLabel("deactivated", locale), value: employees.deactivated },
                  ]}
                />
              </Panel>
            ) : null}
            {lowStock.length > 0 ? (
              <Panel title={t("dash.lowStock", { count: lowStock.length })} isRegion actions={<Link href="/admin/inventory">{t("nav.inventory")}</Link>}>
                <RecordRows
                  label={t("dash.lowStockHint")}
                  rows={lowStock.slice(0, ROWS).map((item) => ({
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
          </VStack>
        </Grid>
      ) : null}
    </>
  );
}
