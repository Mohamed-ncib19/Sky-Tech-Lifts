import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getProject } from "@/server/services/projects";
import { DataTable } from "@/ui/data-table";
import {
  Banner,
  Card,
  Divider,
  HStack,
  Heading,
  Link,
  MetadataList,
  MetadataListItem,
  Step,
  Stepper,
  Text,
} from "@/ui/ds";
import { formatDate, formatMoney } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { ElevatorForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import { addElevatorAction } from "../actions";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { created } = await searchParams;
  const project = await orNotFound(getProject(session.ctx, id));
  const seesCustomers = can(session.ctx, "customer.manage");
  const stageIndex = Math.max(
    0,
    project.stages.findIndex((stage) => stage.key === project.stage.key),
  );
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");

  return (
    <Page title={project.name} crumbs={[{ label: "Projects", href: "/admin/projects" }]}>
      {created ? <Banner status="success" title={`Project ${project.reference} created.`} /> : null}
      <HStack gap={3} vAlign="center" wrap="wrap">
        <Text weight="semibold">{project.reference}</Text>
        <StatusBadge status={project.status} />
        {project.delayed ? <StatusBadge status="delayed" /> : null}
      </HStack>

      <Card>
        <Stepper activeStep={stageIndex} label="Project stages" density="compact">
          {project.stages.map((stage, index) => (
            <Step key={stage.key} step={index} label={stage.label} />
          ))}
        </Stepper>
      </Card>

      <Panel title="Overview">
        <MetadataList columns={2}>
            <MetadataListItem label="Customer">
              {seesCustomers ? (
                <Link href={`/admin/customers/${project.customer.id}`}>{project.customer.name}</Link>
              ) : (
                project.customer.name
              )}
            </MetadataListItem>
            <MetadataListItem label="Building">{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
            <MetadataListItem label="Stage">{project.stage.label}</MetadataListItem>
            <MetadataListItem label="Start date">{formatDate(project.startDate)}</MetadataListItem>
            <MetadataListItem label="Expected completion">{formatDate(project.expectedEndDate)}</MetadataListItem>
            {project.contractValue !== null ? (
              <MetadataListItem label="Contract value">{formatMoney(project.contractValue, project.currency)}</MetadataListItem>
            ) : null}
            {project.description ? <MetadataListItem label="Description">{project.description}</MetadataListItem> : null}
          </MetadataList>
        </Panel>

        <Panel title="Elevators">
          {project.elevators.length === 0 ? (
            <Text color="secondary">
              No elevators yet. {project.canEdit ? "Add each elevator of this project below." : ""}
            </Text>
          ) : (
            <DataTable
              label="Elevators of this project"
              density="compact"
              columns={[
                { key: "reference", header: "Elevator", minWidth: 150 },
                { key: "type", header: "Type and make", minWidth: 160, grow: 2 },
                { key: "capacity", header: "Capacity", minWidth: 130 },
                { key: "status", header: "Status", minWidth: 110 },
              ]}
              rows={project.elevators.map((elevator) => ({
                id: elevator.id,
                cells: {
                  reference: (
                    <Text weight="semibold" textWrap="nowrap">
                      {elevator.reference}
                    </Text>
                  ),
                  type: [elevator.elevatorType, elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || "—",
                  capacity:
                    [
                      elevator.capacityKg ? `${elevator.capacityKg} kg` : null,
                      elevator.floorsServed ? `${elevator.floorsServed} floors` : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—",
                  status: <StatusBadge status={elevator.status} />,
                },
              }))}
            />
          )}
          {project.canEdit ? (
            <>
              <Divider />
              <Heading level={4} accessibilityLevel={3}>
                Add an elevator
              </Heading>
              <ElevatorForm action={addElevatorAction.bind(null, project.id)} />
            </>
          ) : null}
      </Panel>
    </Page>
  );
}
