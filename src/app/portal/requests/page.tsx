import type { Metadata } from "next";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { listPortalRequests } from "@/modules/maintenance";
import { Button, HStack, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Requests" };

// The client's maintenance requests, newest first (CLP-13).
export default async function PortalRequestsPage() {
  const session = await requireArea("portal");
  const requests = await listPortalRequests(session.ctx);

  return (
    <Page title="Requests" actions={<Button label="Request maintenance" href="/portal/requests/new" variant="primary" />}>
      {requests.length === 0 ? (
        <EmptyState
          title="You have not asked for maintenance yet"
          description="Send a request and follow it here, from our answer to the visit."
          actionLabel="Request maintenance"
          actionHref="/portal/requests/new"
        />
      ) : (
        <Panel title={`Your requests (${requests.length})`} isRegion regionLabel="Your requests">
          <RecordRows
            label="Your requests"
            rows={requests.map((request) => ({
              id: request.id,
              href: `/portal/requests/${request.id}`,
              title: `${request.reference}, ${REQUEST_CATEGORIES[request.category]}`,
              detail: (
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    {request.buildingName}, {request.elevatorReference}.{" "}
                    {request.appointment
                      ? `Appointment on ${formatDate(request.appointment.date)}${request.appointment.time ? ` at ${request.appointment.time}` : ""}.`
                      : `Asked for ${formatDate(request.preferredDate)}.`}
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    <StatusBadge status={`client.${request.status.key}`} />
                  </HStack>
                </VStack>
              ),
            }))}
          />
        </Panel>
      )}
    </Page>
  );
}
