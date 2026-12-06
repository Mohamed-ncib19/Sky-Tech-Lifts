import type { Metadata } from "next";
import { REQUEST_CATEGORIES, REQUEST_LIST_STATES, type RequestListState } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { listMaintenanceFilterOptions, listMaintenanceRequests } from "@/modules/maintenance";
import { isUuid } from "@/server/validation";
import { DataTable } from "@/ui/data-table";
import { Link, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { RequestFilters } from "@/ui/request-filters";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Maintenance" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;
const idOf = (value: string | undefined) => (value && isUuid(value) ? value : undefined);
const dayOf = (value: string | undefined) => {
  const date = value ? new Date(`${value}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
};

// Every maintenance request (MRQ-01), newest first, narrowed by the filters in
// the address (MRQ-02). A value that makes no sense is ignored.
export default async function MaintenancePage({ searchParams }: PageProps<"/admin/maintenance">) {
  const session = await requireArea("admin");
  const params = await searchParams;
  const state = one(params.state);
  const filter = {
    state: state && state in REQUEST_LIST_STATES ? (state as RequestListState) : undefined,
    customerId: idOf(one(params.customer)),
    buildingId: idOf(one(params.building)),
    assigneeId: idOf(one(params.person)),
    from: dayOf(one(params.from)),
    to: dayOf(one(params.to)),
  };
  const filtered = Object.values(filter).some(Boolean);
  const [requests, options] = await orNotFound(
    Promise.all([listMaintenanceRequests(session.ctx, filter), listMaintenanceFilterOptions(session.ctx)]),
  );
  const nothingYet = requests.length === 0 && !filtered;

  return (
    <Page title="Maintenance">
      {nothingYet ? null : (
        <Panel title="Filters" isRegion>
          <RequestFilters
            key={JSON.stringify(params)}
            values={{
              state: filter.state,
              customer: filter.customerId,
              building: filter.buildingId,
              person: filter.assigneeId,
              from: filter.from?.toISOString().slice(0, 10),
              to: filter.to?.toISOString().slice(0, 10),
            }}
            customers={options.customers.map((entry) => ({ value: entry.id, label: entry.name }))}
            buildings={options.buildings.map((entry) => ({ value: entry.id, label: entry.name }))}
            people={options.people.map((entry) => ({ value: entry.id, label: entry.name }))}
          />
        </Panel>
      )}
      {nothingYet ? (
        <EmptyState
          title="No maintenance request yet"
          description="A request appears here as soon as a client sends one from the portal."
        />
      ) : requests.length === 0 ? (
        <EmptyState compact title="No request matches these filters" description="Change a filter, or clear them to see every request." />
      ) : (
        <Panel title={`Requests (${requests.length})`} isRegion regionLabel="Requests">
          <DataTable
            label="Maintenance requests"
            columns={[
              // One unit of 90 for every column, so the table fits beside the sidebar.
              { key: "request", header: "Request", grow: 2, minWidth: 180 },
              { key: "place", header: "Client and place", grow: 2.6, minWidth: 234 },
              { key: "asked", header: "Asked for", grow: 1.5, minWidth: 135 },
              { key: "visit", header: "Appointment", grow: 1.8, minWidth: 162 },
              { key: "urgency", header: "Urgency", grow: 1.5, minWidth: 135 },
              { key: "status", header: "Status", grow: 2.2, minWidth: 198 },
            ]}
            rows={requests.map((request) => ({
              id: request.id,
              cells: {
                request: (
                  <VStack gap={0}>
                    <Link href={`/admin/maintenance/${request.id}`}>{request.reference}</Link>
                    <Text type="supporting" color="secondary">
                      {REQUEST_CATEGORIES[request.category]}
                    </Text>
                  </VStack>
                ),
                place: (
                  <VStack gap={0}>
                    <Text>{request.customerName}</Text>
                    <Text type="supporting" color="secondary">
                      {request.buildingName}, {request.elevatorReference}
                    </Text>
                  </VStack>
                ),
                asked: (
                  <VStack gap={0}>
                    <Text>{formatDate(request.preferredDate)}</Text>
                    <Text type="supporting" color="secondary">
                      {request.plannedByCompany ? "planned by us" : `sent ${formatDate(request.createdAt)}`}
                    </Text>
                  </VStack>
                ),
                visit: request.visit ? (
                  <VStack gap={0}>
                    <Text>{formatDate(request.visit.scheduledDate)}</Text>
                    <Text type="supporting" color="secondary">
                      {request.visit.assigneeName ?? "Nobody assigned"}
                    </Text>
                  </VStack>
                ) : (
                  "Not set"
                ),
                urgency: <StatusBadge status={`urgency.${request.urgency}`} />,
                status: <StatusBadge status={request.visit ? `visit.${request.visit.status}` : `request.${request.status}`} />,
              },
            }))}
          />
        </Panel>
      )}
    </Page>
  );
}
