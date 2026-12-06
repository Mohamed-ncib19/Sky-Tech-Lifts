import type { Metadata } from "next";
import { listProjectActivity } from "@/modules/activity";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { listAssignableUsers } from "@/modules/identity";
import { getProject, listProjectStageHistory } from "@/modules/projects";
import { listProjectTasks, mayManageTasks } from "@/modules/tasks";
import { createTaskAction } from "@/app/task-actions";
import { ActionDialog } from "@/ui/action-dialog";
import { ActivityRows } from "@/ui/activity-rows";
import { ElevatorStatusForm } from "@/ui/completion-forms";
import { DataTable } from "@/ui/data-table";
import { Banner, Button, Card, Grid, HStack, Link, MetadataList, MetadataListItem, Step, Stepper, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { formatDate, formatMoney } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { ElevatorForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { MoveStageForm } from "@/ui/stage-forms";
import { NewTaskForm, TeamForm } from "@/ui/task-forms";
import { TaskProgress } from "@/ui/task-progress";
import { TaskTable } from "@/ui/task-table";
import { DueToken, RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";
import { addElevatorAction, addTeamMemberAction, moveStageAction, removeTeamMemberAction, setElevatorStatusAction } from "../actions";

export const metadata: Metadata = { title: "Project" };

const TABS = ["overview", "tasks", "team", "elevators", "completion", "activity"] as const;
type TabKey = (typeof TABS)[number];
const ROLE_LABEL = { chief: "Chief", manager: "Manager", technician: "Technician" } as const;

// One project, one part at a time (?tab=…). The header says where the project
// stands and what it needs next; every form opens from a button.
export default async function ProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { created, tab: requested } = await searchParams;
  const tab: TabKey = TABS.find((key) => key === requested) ?? "overview";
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
  const stageIndex = Math.max(
    0,
    project.stages.findIndex((stage) => stage.key === project.stage.key),
  );
  const stageHistory = tab === "overview" ? await listProjectStageHistory(session.ctx, id) : [];
  const activity = tab === "activity" ? await listProjectActivity(session.ctx, id) : [];
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");
  const base = `/admin/projects/${project.id}`;
  const chief = project.team.find((member) => member.role === "chief");
  const isOpen = ["draft", "active", "on_hold"].includes(project.status);
  const awaitsReview = project.status === "pending_final_approval";
  const completedTasks = tasks.filter((task) => task.status === "completed").length;

  const newTask = canManageTasks ? (
    <ActionDialog
      label="New task"
      icon="add"
      variant={awaitsReview ? "secondary" : "primary"}
      description="A title is enough. The rest can follow.">
      <NewTaskForm action={createTaskAction.bind(null, project.id)} people={people} />
    </ActionDialog>
  ) : null;

  return (
    <Page title={project.name} crumbs={[{ label: "Projects", href: "/admin/projects" }]} actions={newTask}>
      {created ? <Banner status="success" title={`Project ${project.reference} created.`} /> : null}

      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Project status">
        <Text weight="semibold">{project.reference}</Text>
        <StatusBadge status={project.status} />
        {project.status === "completed" ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
        <Text color="secondary">{chief ? `Chief: ${chief.fullName}` : "No chief yet"}</Text>
      </HStack>

      {awaitsReview ? (
        <Banner
          status="info"
          title="The final completion waits for a decision"
          description="The chief has submitted the completion report with photos."
          endContent={<Button label="Review final completion" href={`${base}/completion`} variant="primary" size="sm" />}
        />
      ) : isOpen && !chief && project.canAssign ? (
        <Banner
          status="warning"
          title="Nobody leads this project on site"
          description="Assign a chief: only the chief can submit the final completion."
          endContent={tab === "team" ? undefined : <Button label="Assign a chief" href={`${base}?tab=team`} variant="secondary" size="sm" />}
        />
      ) : null}

      <PageTabs
        label="Parts of the project"
        value={tab}
        tabs={[
          { value: "overview", label: "Overview", href: base },
          { value: "tasks", label: "Tasks", href: `${base}?tab=tasks`, count: tasks.length },
          { value: "team", label: "Team", href: `${base}?tab=team`, count: project.team.length },
          { value: "elevators", label: "Elevators", href: `${base}?tab=elevators`, count: project.elevators.length },
          { value: "completion", label: "Final completion", href: `${base}?tab=completion` },
          { value: "activity", label: "Activity", href: `${base}?tab=activity` },
        ]}
      />

      {tab === "overview" ? (
        <>
          <Card role="region" aria-label="Stage">
            <VStack gap={4}>
              <Stepper activeStep={stageIndex} label="Project stages" density="compact">
                {project.stages.map((stage, index) => (
                  <Step key={stage.key} step={index} label={stage.label} />
                ))}
              </Stepper>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text color="secondary">Now in: {project.stage.label}</Text>
                {project.canMoveStage ? (
                  <ActionDialog
                    label="Move to another stage"
                    title="Move the project to another stage"
                    description={`Now in: ${project.stage.label}. The move is kept in the stage history.`}
                    variant="secondary"
                    size="sm">
                    <MoveStageForm
                      action={moveStageAction.bind(null, project.id)}
                      stages={project.stages.filter((stage) => stage.id !== project.stage.id).map((stage) => ({ value: stage.id, label: stage.label }))}
                    />
                  </ActionDialog>
                ) : null}
                <ActionDialog label="Stage history" title="Stage history" variant="ghost" size="sm">
                  <RecordRows
                    label="Stage history"
                    rows={stageHistory.map((line) => ({
                      id: line.id,
                      title: line.fromLabel ? `${line.fromLabel} to ${line.toLabel}` : `Started in ${line.toLabel}`,
                      detail: (
                        <VStack gap={0}>
                          <Text type="supporting" color="secondary">
                            {formatDate(line.at)}
                            {line.actorName ? `, ${line.actorName}` : ""}
                          </Text>
                          {line.note ? <Text>{line.note}</Text> : null}
                        </VStack>
                      ),
                    }))}
                  />
                </ActionDialog>
              </HStack>
            </VStack>
          </Card>
          <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
            <Panel title="Details">
              <MetadataList>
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
            <Panel title="Progress" actions={<Link href={`${base}?tab=tasks`}>Open tasks</Link>}>
              <VStack gap={4}>
                <TaskProgress label="Tasks completed" completed={completedTasks} total={tasks.length} />
                <MetadataList>
                  <MetadataListItem label="Chief">{chief?.fullName ?? "Nobody yet"}</MetadataListItem>
                  <MetadataListItem label="Team">
                    {project.team.length === 1 ? "1 person" : `${project.team.length} people`}
                  </MetadataListItem>
                  <MetadataListItem label="Elevators">{project.elevators.length}</MetadataListItem>
                </MetadataList>
              </VStack>
            </Panel>
          </Grid>
        </>
      ) : null}

      {tab === "tasks" ? (
        tasks.length === 0 ? (
          <EmptyState
            compact
            title="No tasks yet"
            description={canManageTasks ? "Create the first one with New task: a title is enough." : "Tasks appear here once they are created."}
          />
        ) : (
          <Panel title="Tasks">
            <TaskTable label="Tasks of this project" tasks={tasks} area="admin" showProject={false} />
          </Panel>
        )
      ) : null}

      {tab === "team" ? (
        <Panel
          title="Team"
          actions={
            project.canAssign ? (
              <ActionDialog label="Add a person" icon="person" size="sm" description="Choose the person and their role on this project.">
                <TeamForm action={addTeamMemberAction.bind(null, project.id)} people={people} />
              </ActionDialog>
            ) : null
          }>
          {project.team.length === 0 ? (
            <Text color="secondary">
              Nobody is assigned yet. {project.canAssign ? "Add the chief and the technicians with Add a person." : ""}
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
        </Panel>
      ) : null}

      {tab === "elevators" ? (
        <Panel
          title="Elevators"
          actions={
            project.canEdit ? (
              <HStack gap={2} wrap="wrap">
                {project.elevators.length > 0 ? (
                  <ActionDialog label="Change a status" size="sm">
                    <ElevatorStatusForm
                      action={setElevatorStatusAction.bind(null, project.id)}
                      elevators={project.elevators.map((elevator) => ({ value: elevator.id, label: elevator.reference }))}
                    />
                  </ActionDialog>
                ) : null}
                <ActionDialog label="Add an elevator" icon="add" size="sm" width={640}>
                  <ElevatorForm action={addElevatorAction.bind(null, project.id)} />
                </ActionDialog>
              </HStack>
            ) : null
          }>
          {project.elevators.length === 0 ? (
            <Text color="secondary">
              No elevators yet. {project.canEdit ? "Add each elevator of this project with Add an elevator." : ""}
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
                  reference: <Link href={`/admin/elevators/${elevator.id}`}>{elevator.reference}</Link>,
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
        </Panel>
      ) : null}

      {tab === "activity" ? (
        <Panel title="Activity" isRegion>
          <Text color="secondary">What was done on this project, its team, its tasks and its elevators. Newest first, the last 50.</Text>
          <ActivityRows label="Activity of the project" lines={activity} />
        </Panel>
      ) : null}

      {tab === "completion" ? (
        <Panel
          title="Final completion"
          actions={
            <Button
              label={awaitsReview ? "Review final completion" : "Open final completion"}
              href={`${base}/completion`}
              variant={awaitsReview ? "primary" : "secondary"}
              size="sm"
            />
          }>
          <Text color="secondary">
            {awaitsReview
              ? "The chief has submitted the completion report with photos. It waits for a decision."
              : project.status === "completed"
                ? "The completion was approved. The report, the photos and every earlier submission stay available."
                : "The chief of the project submits the completion report with photos; an administrator then approves it."}
          </Text>
        </Panel>
      ) : null}
    </Page>
  );
}
