import type { Metadata } from "next";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { listMaintenanceRequests } from "@/modules/maintenance";
import { DataTable } from "@/ui/data-table";
import { Link, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Maintenance" };

// Every maintenance request (MRQ-01), newest first.
export default async function MaintenancePage() {
  const session = await requireArea("admin");
  const requests = await orNotFound(listMaintenanceRequests(session.ctx));

  return (
    <Page title="Maintenance">
      {requests.length === 0 ? (
        <EmptyState
          title="No maintenance request yet"
          description="A request appears here as soon as a client sends one from the portal."
        />
      ) : (
        <Panel title={`Requests (${requests.length})`} isRegion regionLabel="Requests">
          <DataTable
            label="Maintenance requests"
            columns={[
              // One unit of 95 for every column, so the table fits beside the sidebar.
              { key: "request", header: "Request", grow: 2, minWidth: 190 },
              { key: "place", header: "Client and place", grow: 2.8, minWidth: 266 },
              { key: "asked", header: "Asked for", grow: 1.2, minWidth: 114 },
              { key: "submitted", header: "Submitted", grow: 1.2, minWidth: 114 },
              { key: "urgency", header: "Urgency", grow: 1.5, minWidth: 142 },
              { key: "status", header: "Status", grow: 2, minWidth: 190 },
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
                asked: formatDate(request.preferredDate),
                submitted: formatDate(request.createdAt),
                urgency: <StatusBadge status={`urgency.${request.urgency}`} />,
                status: <StatusBadge status={`request.${request.status}`} />,
              },
            }))}
          />
        </Panel>
      )}
    </Page>
  );
}
