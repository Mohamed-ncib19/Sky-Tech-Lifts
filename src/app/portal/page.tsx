import type { Metadata } from "next";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { getPortalCustomer } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { getPortalOverview, listPortalRequests } from "@/modules/maintenance";
import { Button, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Overview" };

// The client's home (CLP-07): what they have with us, what they asked for,
// and the one thing they come here to do. Everything shown is limited to
// their own customer and buildings by the services.
export default async function PortalHomePage() {
  const session = await requireArea("portal");
  const [customer, overview, requests] = await Promise.all([
    getPortalCustomer(session.ctx),
    getPortalOverview(session.ctx),
    listPortalRequests(session.ctx),
  ]);
  const firstName = session.user.fullName.split(" ")[0];
  const recent = requests.slice(0, 5);
  const company: [string, string | null][] = [
    ["Address", [customer.address, customer.city].filter(Boolean).join(", ") || null],
    ["Phone", customer.phone],
    ["Email", customer.email],
  ];

  return (
    <Page
      title={`Hello, ${firstName}`}
      actions={overview.elevators > 0 ? <Button label="Request maintenance" href="/portal/requests/new" variant="primary" size="lg" /> : null}>
      {overview.buildings === 0 ? (
        <EmptyState
          title="No building is linked to your account yet"
          description="Your buildings and elevators appear here once they are registered for your company."
        />
      ) : (
        <VStack gap={4}>
          <Grid columns={{ minWidth: 150, max: 4, repeat: "fit" }} gap={4}>
            <KpiCard label="Buildings" value={overview.buildings} />
            <KpiCard label="Installed elevators" value={overview.installedElevators} note={`of ${overview.elevators} registered`} />
            <KpiCard label="Active requests" value={overview.activeRequests} />
            <KpiCard label="Pending requests" value={overview.pendingRequests} note="waiting for our answer" />
          </Grid>

          <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
            <Panel
              title="Your requests"
              isRegion
              actions={requests.length > recent.length ? <Link href="/portal/requests">All {requests.length} requests</Link> : null}>
              {recent.length === 0 ? (
                <Text color="secondary">You have not asked for maintenance yet.</Text>
              ) : (
                <RecordRows
                  label="Your requests"
                  rows={recent.map((request) => ({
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
              )}
            </Panel>

            <Panel title={customer.name} isRegion regionLabel="Your company">
              <MetadataList>
                {company.map(([label, value]) => (
                  <MetadataListItem key={label} label={label}>
                    {value ?? "—"}
                  </MetadataListItem>
                ))}
              </MetadataList>
              <Link href="/portal/buildings">Your buildings and elevators</Link>
            </Panel>
          </Grid>
        </VStack>
      )}
    </Page>
  );
}
