import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { listAssignableUsers } from "@/modules/identity";
import { getProject } from "@/modules/projects";
import { listProjectTasks, mayManageTasks } from "@/modules/tasks";
import { createTaskAction } from "@/app/task-actions";
import { DataTable } from "@/ui/data-table";
import {
  Banner,
  Button,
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
import { ButtonForm } from "@/ui/fields";
import { NewTaskForm, TeamForm } from "@/ui/task-forms";
import { TaskTable } from "@/ui/task-table";
import { ElevatorStatusForm } from "@/ui/completion-forms";
import { addElevatorAction, addTeamMemberAction, removeTeamMemberAction, setElevatorStatusAction } from "../actions";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { created } = await searchParams;
  const project = await orNotFound(getProject(session.ctx, id));
  const seesCustomers = can(session.ctx, "customer.manage");
  const [tasks, canManageTasks] = await Promise.all([listProjectTasks(session.ctx, id), mayManageTasks(session.ctx, id)]);
  // The list of people is loaded only for someone who may use it.
  const people =
    project.canAssign || canManageTasks
      ? (await listAssignableUsers()).map((person) => ({
          value: person.id,
          label: `${person.fullName} (${person.roles.join(", ") || "no role"})`,
        }))
      : [];
  const ROLE_LABEL = { chief: "Chief", manager: "Manager", technician: "Technician" } as const;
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

        <Panel
        title="Final completion"
        actions={
          <Button
            label={project.status === "pending_final_approval" ? "Review final completion" : "Open final completion"}
            href={`/admin/projects/${project.id}/completion`}
            variant={project.status === "pending_final_approval" ? "primary" : "secondary"}
            size="sm"
          />
        }>
        <Text color="secondary">
          {project.status === "pending_final_approval"
            ? "The chief has submitted the completion report with photos. It waits for a decision."
            : project.status === "completed"
              ? "The completion was approved. The report, the photos and every earlier submission stay available."
              : "The chief of the project submits the completion report with photos; an administrator then approves it."}
        </Text>
      </Panel>

      <Panel title="Tasks">
        {tasks.length === 0 ? (
          <Text color="secondary">
            No tasks yet. {canManageTasks ? "Create the first one below: a title is enough." : ""}
          </Text>
        ) : (
          <TaskTable label="Tasks of this project" tasks={tasks} area="admin" showProject={false} />
        )}
        {canManageTasks ? (
          <>
            <Divider />
            <Heading level={4} accessibilityLevel={3}>
              New task
            </Heading>
            <NewTaskForm action={createTaskAction.bind(null, project.id)} people={people} />
          </>
        ) : null}
      </Panel>

      <Panel title="Team">
        {project.team.length === 0 ? (
          <Text color="secondary">
            Nobody is assigned yet. {project.canAssign ? "Add the chief and the technicians below." : ""}
          </Text>
        ) : (
          <DataTable
            label="Team of this project"
            density="compact"
            columns={[
              { key: "person", header: "Person", minWidth: 180, grow: 2 },
              { key: "role", header: "Role on the project", minWidth: 150 },
              { key: "since", header: "Since", minWidth: 120 },
              ...(project.canAssign ? [{ key: "remove", header: "Remove", minWidth: 220 }] : []),
            ]}
            rows={project.team.map((member) => ({
              id: member.id,
              cells: {
                person: <Text weight="semibold">{member.fullName}</Text>,
                role: ROLE_LABEL[member.role],
                since: formatDate(member.assignedAt),
                remove: (
                  <ButtonForm
                    action={removeTeamMemberAction.bind(null, project.id, member.id)}
                    label={`Remove ${member.fullName}`}
                  />
                ),
              },
            }))}
          />
        )}
        {project.pastTeam.length > 0 ? (
          <Text type="supporting" color="secondary">
            Left the team:{" "}
            {project.pastTeam
              .map((member) => `${member.fullName} (${ROLE_LABEL[member.role]}, until ${formatDate(member.endedAt)})`)
              .join("; ")}
          </Text>
        ) : null}
        {project.canAssign ? (
          <>
            <Divider />
            <Heading level={4} accessibilityLevel={3}>
              Add a person
            </Heading>
            <TeamForm action={addTeamMemberAction.bind(null, project.id)} people={people} />
          </>
        ) : null}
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
          {project.canEdit && project.elevators.length > 0 ? (
            <>
              <Divider />
              <Heading level={4} accessibilityLevel={3}>
                Change a status
              </Heading>
              <ElevatorStatusForm
                action={setElevatorStatusAction.bind(null, project.id)}
                elevators={project.elevators.map((elevator) => ({ value: elevator.id, label: elevator.reference }))}
              />
            </>
          ) : null}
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
