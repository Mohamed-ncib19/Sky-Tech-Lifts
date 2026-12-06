import type { Metadata } from "next";
import { REPORT_OUTCOMES } from "@/domain/maintenance-report";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { listElevatorContracts, listElevatorMaintenance } from "@/modules/maintenance";
import { getElevator } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Elevator" };

// One elevator (ELV-01, MHI-02): what it is, where it is, and everything that
// was asked and done on it, newest first. Each row opens the request.
export default async function ElevatorPage({ params }: PageProps<"/admin/elevators/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const elevator = await orNotFound(getElevator(session.ctx, id));
  const seesMaintenance = can(session.ctx, "maintenance.view_all") || can(session.ctx, "maintenance.request.review");
  const [history, contracts] = seesMaintenance
    ? await Promise.all([listElevatorMaintenance(session.ctx, elevator.id), listElevatorContracts(session.ctx, elevator.id)])
    : [[], []];
  const capacity = [
    elevator.capacityKg ? `${elevator.capacityKg} kg` : null,
    elevator.capacityPassengers ? `${elevator.capacityPassengers} passengers` : null,
  ].filter(Boolean);

  return (
    <Page
      title={elevator.reference}
      crumbs={elevator.projectId ? [{ label: elevator.projectName ?? "Project", href: `/admin/projects/${elevator.projectId}?tab=elevators` }] : []}>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Elevator status">
        <StatusBadge status={elevator.status} />
      </HStack>

      <Panel title="Elevator" isRegion>
        <MetadataList>
          <MetadataListItem label="Customer">{elevator.customerName}</MetadataListItem>
          <MetadataListItem label="Building">
            {[elevator.buildingName, elevator.buildingAddress].filter(Boolean).join(", ")}
          </MetadataListItem>
          <MetadataListItem label="Type">{elevator.elevatorType ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Make and model">
            {[elevator.manufacturer, elevator.model].filter(Boolean).join(" ") || "Not recorded"}
          </MetadataListItem>
          <MetadataListItem label="Serial number">{elevator.serialNumber ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Capacity">{capacity.join(", ") || "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Floors served">{elevator.floorsServed ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Installed on">{elevator.installationDate ? formatDate(elevator.installationDate) : "Not yet"}</MetadataListItem>
          <MetadataListItem label="Warranty until">{elevator.warrantyEnd ? formatDate(elevator.warrantyEnd) : "Not recorded"}</MetadataListItem>
        </MetadataList>
      </Panel>

      {contracts.length > 0 ? (
        <Panel title="Maintenance contracts" isRegion>
          <RecordRows
            label="Maintenance contracts"
            rows={contracts.map((contract) => ({
              id: contract.id,
              href: `/admin/contracts/${contract.id}`,
              title: contract.reference,
              detail: (
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={`contract.${contract.state}`} />
                  <Text type="supporting" color="secondary">
                    {formatDate(contract.startDate)} to {contract.endDate ? formatDate(contract.endDate) : "no end"}
                  </Text>
                </HStack>
              ),
            }))}
          />
        </Panel>
      ) : null}

      {seesMaintenance ? (
        <Panel title="Maintenance history" isRegion>
          {history.length === 0 ? (
            <EmptyState compact title="No maintenance yet" description="Requests and visits for this elevator appear here, newest first." />
          ) : (
            <RecordRows
              label="Maintenance history"
              rows={history.map((request) => ({
                id: request.id,
                href: `/admin/maintenance/${request.id}`,
                title: `${request.reference}, ${REQUEST_CATEGORIES[request.category]}`,
                detail: (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <StatusBadge status={`request.${request.status}`} />
                      <Text type="supporting" color="secondary">
                        Asked on {formatDate(request.createdAt)}
                      </Text>
                    </HStack>
                    <Text type="supporting" color="secondary">
                      {request.description}
                    </Text>
                    {request.visits.map((visit) => (
                      <Text key={visit.id}>
                        {visit.completedOn
                          ? [
                              `${visit.reference}, completed on ${formatDate(visit.completedOn)}`,
                              visit.assigneeName ? `by ${visit.assigneeName}` : null,
                              visit.outcome ? REPORT_OUTCOMES[visit.outcome] : null,
                              visit.workPerformed,
                            ]
                              .filter(Boolean)
                              .join(". ")
                          : `${visit.reference}, appointment on ${formatDate(visit.scheduledDate)}${visit.assigneeName ? `, ${visit.assigneeName}` : ""}`}
                      </Text>
                    ))}
                  </VStack>
                ),
              }))}
            />
          )}
        </Panel>
      ) : null}
    </Page>
  );
}
