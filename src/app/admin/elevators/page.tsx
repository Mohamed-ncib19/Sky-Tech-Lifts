import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { ELEVATOR_STATUSES, listElevatorFilterOptions, listElevators } from "@/modules/projects";
import { isUuid } from "@/server/validation";
import { DataTable } from "@/ui/data-table";
import { Card, Link, Text, VStack } from "@/ui/ds";
import { ElevatorFilters } from "@/ui/elevator-filters";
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
  const session = await requireArea("admin");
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
    <Page title="Elevators">
      {filtered || elevators.length > 0 ? (
        <Card role="region" aria-label="Filters">
          <ElevatorFilters
            key={JSON.stringify(filter)}
            values={{ status: filter.status, building: filter.buildingId }}
            buildings={options.buildings.map((entry) => ({ value: entry.id, label: entry.name }))}
          />
        </Card>
      ) : null}
      {elevators.length === 0 ? (
        filtered ? (
          <EmptyState title="No elevator matches" description="Change the filters, or clear them to see every elevator." actionLabel="Clear" actionHref="/admin/elevators" />
        ) : (
          <EmptyState title="No elevator yet" description="Elevators are added on a project: when it is created, or on its Elevators tab." />
        )
      ) : (
        <Card role="region" aria-label={filtered ? `Elevators found (${elevators.length})` : `Elevators (${elevators.length})`}>
          <DataTable
            label="Elevators"
            columns={[
              { key: "elevator", header: "Elevator", grow: 1.6, minWidth: 160 },
              { key: "place", header: "Customer and building", grow: 2.4, minWidth: 220 },
              { key: "project", header: "Project", grow: 2, minWidth: 180 },
              { key: "status", header: "Status", grow: 1.6, minWidth: 180 },
            ]}
            rows={elevators.map((elevator) => ({
              id: elevator.id,
              cells: {
                elevator: (
                  <VStack gap={0}>
                    <Link href={`/admin/elevators/${elevator.id}`}>{elevator.reference}</Link>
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
                project: elevator.projectId ? <Link href={`/admin/projects/${elevator.projectId}`}>{elevator.projectName}</Link> : <Text color="secondary">None</Text>,
                status: <StatusBadge status={elevator.status} />,
              },
            }))}
          />
        </Card>
      )}
    </Page>
  );
}
