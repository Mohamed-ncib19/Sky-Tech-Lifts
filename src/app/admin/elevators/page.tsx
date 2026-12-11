import { ELEVATOR_TYPES, type ElevatorType } from "@/domain/elevator-types";
import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { ELEVATOR_STATUSES, listElevatorFilterOptions, listElevators } from "@/modules/projects";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { DrillNote } from "@/ui/drill-note";
import { ElevatorFilters } from "@/ui/elevator-filters";
import { IconDisc } from "@/ui/dashboard-widgets";
import { HStack, Link, Text, VStack } from "@/ui/ds";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const generateMetadata = pageTitle("nav.elevators");

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
type Status = (typeof ELEVATOR_STATUSES)[number];

// Every elevator the person may see, across projects (P2-020), narrowed by the
// filters in the address. A value that makes no sense is ignored.
export default async function ElevatorsPage({ searchParams }: PageProps<"/admin/elevators">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const status = one(params.status);
  const building = one(params.building);
  const type = one(params.type);
  const filter = {
    status: ELEVATOR_STATUSES.includes(status as Status) ? (status as Status) : undefined,
    buildingId: building && isUuid(building) ? building : undefined,
    elevatorType: (ELEVATOR_TYPES as readonly string[]).includes(type ?? "") ? (type as ElevatorType) : undefined,
  };
  const filtered = Object.values(filter).some(Boolean);
  const [elevators, options] = await orNotFound(Promise.all([listElevators(session.ctx, filter), listElevatorFilterOptions(session.ctx)]));
  const filters = (
    <ElevatorFilters
      key={JSON.stringify(filter)}
      values={{ status: filter.status, building: filter.buildingId }}
      buildings={options.buildings.map((entry) => ({ value: entry.id, label: entry.name }))}
    />
  );

  return (
    <Page title={t("pages.elevators.title")} subtitle={t("pages.elevators.subtitle")}>
      {filter.elevatorType ? (
        <DrillNote
          title={t("drill.type", { type: elevatorTypeLabel(filter.elevatorType, locale) ?? filter.elevatorType })}
          description={t("drill.fromDashboard")}
          clearLabel={t("drill.showAll")}
          clearHref="/admin/elevators"
        />
      ) : null}
      {elevators.length === 0 ? (
        filtered ? (
          <TableRegion label={t("pages.elevators.title")} toolbar={filters} count={0}>
            <EmptyState
              compact
              title={t("pages.elevators.noMatchTitle")}
              description={t("pages.elevators.noMatchDesc")}
              actionLabel={t("common.clear")}
              actionHref="/admin/elevators"
            />
          </TableRegion>
        ) : (
          <EmptyState title={t("pages.elevators.emptyTitle")} description={t("pages.elevators.emptyDesc")} />
        )
      ) : (
        <TableRegion label={t("pages.elevators.title")} toolbar={filters} count={elevators.length}>
          <DataTable
            label={t("pages.elevators.title")}
            columns={[
              { key: "elevator", header: t("col.elevator"), grow: 1.6, minWidth: 160 },
              { key: "place", header: t("col.customerBuilding"), grow: 2.4, minWidth: 220 },
              { key: "project", header: t("col.project"), grow: 2, minWidth: 180 },
              { key: "status", header: t("col.status"), grow: 1.6, minWidth: 180 },
            ]}
            rows={elevators.map((elevator) => ({
              id: elevator.id,
              cells: {
                elevator: (
                  <HStack gap={3} vAlign="center">
                    {/* The tile's colour follows the elevator's state: in service, under maintenance, out, being built. */}
                    <IconDisc
                      icon="elevators"
                      color={elevator.status === "operational" ? "green" : elevator.status === "out_of_service" ? "red" : elevator.status === "under_maintenance" ? "orange" : "blue"}
                      size={36}
                      solid
                      shape="tile"
                    />
                    <VStack gap={0}>
                      <Link href={`/admin/elevators/${elevator.id}`} className="font-condensed tabular-nums">
                        {elevator.reference}
                      </Link>
                      {elevatorTypeLabel(elevator.elevatorType, locale) ? (
                        <Text type="supporting" color="secondary">
                          {elevatorTypeLabel(elevator.elevatorType, locale)}
                        </Text>
                      ) : null}
                    </VStack>
                  </HStack>
                ),
                place: (
                  <VStack gap={0}>
                    <Text>{elevator.customerName}</Text>
                    <Text type="supporting" color="secondary">
                      {elevator.buildingName}
                    </Text>
                  </VStack>
                ),
                project: elevator.projectId ? (
                  <Link href={`/admin/projects/${elevator.projectId}`}>{elevator.projectName}</Link>
                ) : (
                  <Text color="secondary">{t("common.none")}</Text>
                ),
                status: <StatusBadge status={elevator.status} />,
              },
            }))}
          />
        </TableRegion>
      )}
    </Page>
  );
}
