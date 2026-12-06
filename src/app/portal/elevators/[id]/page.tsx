import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { REPORT_OUTCOMES } from "@/domain/maintenance-report";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { getPortalElevator } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listPortalElevatorMaintenance } from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import { Button, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Elevator" };

// One of the client's own elevators (CLP-04, MHI-03): what it is and its
// maintenance history. Another customer's elevator is "not found".
export default async function PortalElevatorPage({ params }: PageProps<"/portal/elevators/[id]">) {
  const session = await requireArea("portal");
  const { id } = await params;
  const [elevator, history] = await Promise.all([getPortalElevator(session.ctx, id), listPortalElevatorMaintenance(session.ctx, id)]).catch(
    (error) => {
      if (error instanceof AppError) notFound();
      throw error;
    },
  );

  return (
    <Page
      title={elevator.reference}
      crumbs={[{ label: "Buildings", href: "/portal/buildings" }]}
      actions={<Button label="Request maintenance" href={`/portal/requests/new?elevator=${elevator.id}`} variant="primary" />}>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Elevator status">
        <StatusBadge status={elevator.status} />
      </HStack>

      <Panel title="Elevator" isRegion>
        <MetadataList>
          <MetadataListItem label="Building">{[elevator.buildingName, elevator.buildingAddress].filter(Boolean).join(", ")}</MetadataListItem>
          <MetadataListItem label="Type">{elevator.elevatorType ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Make and model">
            {[elevator.manufacturer, elevator.model].filter(Boolean).join(" ") || "Not recorded"}
          </MetadataListItem>
          <MetadataListItem label="Installed on">{elevator.installationDate ? formatDate(elevator.installationDate) : "Not yet"}</MetadataListItem>
          <MetadataListItem label="Warranty until">{elevator.warrantyEnd ? formatDate(elevator.warrantyEnd) : "Not recorded"}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel title="Maintenance history" isRegion>
        {history.length === 0 ? (
          <EmptyState compact title="No maintenance yet" description="Your requests for this elevator and the work done appear here." />
        ) : (
          <RecordRows
            label="Maintenance history"
            rows={history.map((request) => ({
              id: request.id,
              href: `/portal/requests/${request.id}`,
              title: `${request.reference}, ${REQUEST_CATEGORIES[request.category]}`,
              detail: (
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusBadge status={`client.${request.status.key}`} />
                    <Text type="supporting" color="secondary">
                      Asked on {formatDate(request.createdAt)}
                    </Text>
                  </HStack>
                  {request.visits.map((visit) => (
                    <Text key={visit.reference}>
                      {[
                        visit.completedOn ? `Completed on ${formatDate(visit.completedOn)}` : "Completed",
                        REPORT_OUTCOMES[visit.outcome],
                        visit.workPerformed,
                      ]
                        .filter(Boolean)
                        .join(". ")}
                    </Text>
                  ))}
                </VStack>
              ),
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
