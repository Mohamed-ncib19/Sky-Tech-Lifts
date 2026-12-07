import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { ELEVATOR_STATUSES, listElevatorFilterOptions, listElevators } from "@/modules/projects";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { ElevatorFilters } from "@/ui/elevator-filters";
import { Link, Section, Text, VStack } from "@/ui/ds";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Elevators" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
type Status = (typeof ELEVATOR_STATUSES)[number];

// Every elevator the person may see, across projects (P2-020), narrowed by the
// filters in the address. A value that makes no sense is ignored.
export default async function ElevatorsPage({ searchParams }: PageProps<"/admin/elevators">) {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const status = one(params.status);
  const building = one(params.building);
  const filter = {
    status: ELEVATOR_STATUSES.includes(status as Status) ? (status as Status) : undefined,
    buildingId: building && isUuid(building) ? building : undefined,
  };
  const filtered = Object.values(filter).some(Boolean);
  const [elevators, options] = await orNotFound(Promise.all([listElevators(session.ctx, filter), listElevatorFilterOptions(session.ctx)]));

  return (
    <Page title={t("pages.elevators.title")}>
      {filtered || elevators.length > 0 ? (
        <Section padding={4} role="region" aria-label={t("common.filters")}>
          <ElevatorFilters
            key={JSON.stringify(filter)}
            values={{ status: filter.status, building: filter.buildingId }}
            buildings={options.buildings.map((entry) => ({ value: entry.id, label: entry.name }))}
          />
        </Section>
      ) : null}
      {elevators.length === 0 ? (
        filtered ? (
          <EmptyState
            title={t("pages.elevators.noMatchTitle")}
            description={t("pages.elevators.noMatchDesc")}
            actionLabel={t("common.clear")}
            actionHref="/admin/elevators"
          />
        ) : (
          <EmptyState title={t("pages.elevators.emptyTitle")} description={t("pages.elevators.emptyDesc")} />
        )
      ) : (
        <TableRegion label={`${t("pages.elevators.title")} (${elevators.length})`}>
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
                  <VStack gap={0}>
                    <Link href={`/admin/elevators/${elevator.id}`} className="font-condensed tabular-nums">
                      {elevator.reference}
                    </Link>
                    {elevator.elevatorType ? (
                      <Text type="supporting" color="secondary">
                        {elevator.elevatorType}
                      </Text>
                    ) : null}
                  </VStack>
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
