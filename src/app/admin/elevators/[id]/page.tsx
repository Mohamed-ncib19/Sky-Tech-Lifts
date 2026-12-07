import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { getElevator } from "@/modules/projects";
import { listElevatorMaintenance } from "@/modules/maintenance";
import { listDocuments } from "@/modules/documents";
import { listMaterialsOf } from "@/modules/inventory";
import { orNotFound } from "../../form-helpers";
import { updateElevatorAction } from "../../projects/extra-actions";
import { ActionDialog } from "@/ui/action-dialog";
import { Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { PageTabs } from "@/ui/page-tabs";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { EditProfileForm } from "./edit-profile-form";
import { formatDate } from "@/ui/format";
import { DocumentsPanel, MaterialsPanel } from "../../projects/panels";

export const metadata: Metadata = { title: "Elevator" };

const TABS = ["overview", "history", "documents", "materials"] as const;
type TabKey = (typeof TABS)[number];

// One elevator, seen across projects (P2-020 / P3-001): its technical profile,
// who it belongs to, its maintenance history, its documents and its materials.
// The edit form opens from a button and closes when saved.
export default async function ElevatorPage({ params, searchParams }: PageProps<"/admin/elevators/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { tab: requested } = await searchParams;
  const tab: TabKey = TABS.find((key) => key === requested) ?? "overview";
  const elevator = await orNotFound(getElevator(session.ctx, id));
  const seesMaterials = can(session.ctx, "inventory.manage") || can(session.ctx, "project.view_all") || can(session.ctx, "finance.view");
  const mayEdit = can(session.ctx, "project.create");
  const base = `/admin/elevators/${elevator.id}`;

  const [maintenance, documents, materials] = await Promise.all([
    tab === "history" ? listElevatorMaintenance(session.ctx, id) : null,
    tab === "documents" ? listDocuments(session.ctx, { elevatorId: id }) : null,
    tab === "materials" && seesMaterials ? listMaterialsOf(session.ctx, { elevatorId: id }) : null,
  ]);

  const capacity = [
    elevator.capacityKg ? `${elevator.capacityKg} kg` : null,
    elevator.capacityPassengers ? `${elevator.capacityPassengers} passengers` : null,
  ]
    .filter(Boolean)
    .join(", ") || "—";

  const speed = elevator.speedMps ? `${elevator.speedMps} m/s` : "—";
  const warranty =
    elevator.warrantyStart || elevator.warrantyEnd
      ? `${formatDate(elevator.warrantyStart ?? undefined)} → ${formatDate(elevator.warrantyEnd ?? undefined)}`
      : "—";

  const edit = mayEdit ? (
    <ActionDialog label="Edit profile" icon="settings" size="sm" description="Save the change; it is recorded in the audit log.">
      <EditProfileForm action={updateElevatorAction.bind(null, id)} elevator={elevator} />
    </ActionDialog>
  ) : null;

  return (
    <Page title={elevator.reference} crumbs={[{ label: "Elevators", href: "/admin/elevators" }]} actions={edit}>
      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Elevator status">
        <Text weight="semibold">{elevator.reference}</Text>
        <StatusBadge status={elevator.status} />
        {elevator.serialNumber && <Text color="secondary">Serial {elevator.serialNumber}</Text>}
        {elevator.projectReference ? (
          <Text color="secondary">
            {elevator.projectName} ({elevator.projectReference})
          </Text>
        ) : null}
      </HStack>

      <PageTabs
        label="Parts of the elevator"
        value={tab}
        tabs={[
          { value: "overview", label: "Overview", href: base },
          { value: "history", label: "Maintenance history", href: `${base}?tab=history` },
          { value: "documents", label: "Documents", href: `${base}?tab=documents` },
          ...(seesMaterials ? [{ value: "materials", label: "Materials", href: `${base}?tab=materials` }] : []),
        ]}
      />

      {tab === "overview" ? (
        <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={4}>
          <Panel title="Technical profile" isRegion regionLabel="Technical profile">
            <MetadataList>
              <MetadataListItem label="Type">{elevator.elevatorType ?? "—"}</MetadataListItem>
              <MetadataListItem label="Manufacturer">{elevator.manufacturer ?? "—"}</MetadataListItem>
              <MetadataListItem label="Model">{elevator.model ?? "—"}</MetadataListItem>
              <MetadataListItem label="Serial number">{elevator.serialNumber ?? "—"}</MetadataListItem>
              <MetadataListItem label="Capacity">{capacity}</MetadataListItem>
              <MetadataListItem label="Floors served">{elevator.floorsServed ?? "—"}</MetadataListItem>
              <MetadataListItem label="Speed">{speed}</MetadataListItem>
              <MetadataListItem label="Installation date">{formatDate(elevator.installationDate) ?? "—"}</MetadataListItem>
              <MetadataListItem label="Warranty">{warranty}</MetadataListItem>
              <MetadataListItem label="Specifications">
                {elevator.specifications.length === 0 ? "—" : null}
                {elevator.specifications.map((spec: { name: string; value: string }) => (
                  <Text key={spec.name} type="supporting" color="secondary">
                    {spec.name}: {spec.value}
                  </Text>
                ))}
              </MetadataListItem>
            </MetadataList>
          </Panel>

          <Panel title="Where it is" isRegion regionLabel="Where it is">
            <MetadataList>
              <MetadataListItem label="Customer">{elevator.customerName}</MetadataListItem>
              <MetadataListItem label="Building">{elevator.buildingName}{elevator.buildingAddress ? `, ${elevator.buildingAddress}` : ""}</MetadataListItem>
              <MetadataListItem label="Project">
                {elevator.projectId ? (
                  <Link href={`/admin/projects/${elevator.projectId}`}>{elevator.projectName}</Link>
                ) : (
                  <Text color="secondary">Not tied to a project</Text>
                )}
              </MetadataListItem>
              <MetadataListItem label="Status">{elevator.status}</MetadataListItem>
            </MetadataList>
          </Panel>
        </Grid>
      ) : null}

      {tab === "history" ? (
        <Panel title="Maintenance history" isRegion regionLabel="Maintenance history">
          {maintenance === null ? null : maintenance.length === 0 ? (
            <EmptyState compact title="No maintenance yet" description="Requests and visits for this elevator appear here once they exist." />
          ) : (
            <RecordRows
              label="Maintenance history"
              rows={maintenance.flatMap((request) =>
                request.visits.length === 0
                  ? [
                      {
                        id: `request-${request.id}`,
                        title: <Text weight="semibold">{request.reference}</Text>,
                        detail: (
                          <VStack gap={0}>
                            <Text type="supporting" color="secondary">{request.category}</Text>
                            <Text>{request.status}</Text>
                            <Text type="supporting" color="secondary">Requested {formatDate(request.createdAt)}</Text>
                            {request.preferredDate && <Text type="supporting" color="secondary">Wished for {formatDate(request.preferredDate)}</Text>}
                          </VStack>
                        ),
                      },
                    ]
                  : request.visits.map((visit) => ({
                      id: visit.id,
                      title: (
                        <VStack gap={0}>
                          <Text weight="semibold">{visit.reference}</Text>
                          <Text type="supporting" color="secondary">{request.reference}</Text>
                        </VStack>
                      ),
                      detail: (
                        <VStack gap={0}>
                          <Text type="supporting" color="secondary">{visit.status}</Text>
                          {visit.scheduledDate && <Text>Scheduled {formatDate(visit.scheduledDate)}</Text>}
                          {visit.completedOn && <Text>Completed {formatDate(visit.completedOn)}</Text>}
                          {visit.assigneeName && <Text>By {visit.assigneeName}</Text>}
                          {visit.workPerformed && <Text>{visit.workPerformed}</Text>}
                          {visit.recommendations && <Text type="supporting" color="secondary">{visit.recommendations}</Text>}
                        </VStack>
                      ),
                    }))
              )}
            />
          )}
        </Panel>
      ) : null}

      {tab === "documents" && documents ? (
        <DocumentsPanel documents={documents} mayUpload={can(session.ctx, "document.upload")} target={{ elevatorId: id }} path={base} />
      ) : null}

      {tab === "materials" && materials ? <MaterialsPanel materials={materials} /> : null}
    </Page>
  );
}
