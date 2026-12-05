import { reasonTaskAction, reportProgressAction, simpleTaskAction, assignTaskAction } from "@/app/task-actions";
import type { Area } from "@/domain/areas";
import type { getTask } from "@/modules/tasks";
import { DataTable } from "./data-table";
import { Banner, Divider, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { ButtonForm, type Option } from "./fields";
import { formatDate } from "./format";
import { Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";
import { AssignTaskForm, ProgressForm, ReasonForm } from "./task-forms";

type Task = Awaited<ReturnType<typeof getTask>>;

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const ACTION_LABEL: Record<string, string> = {
  created: "Created",
  assigned: "Assigned",
  reassigned: "Reassigned",
  started: "Started",
  progress_updated: "Progress updated",
  blocked: "Blocked",
  unblocked: "Unblocked",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Returned for correction",
  resumed: "Resumed",
  edited: "Edited",
};

const PRIORITY_LABEL: Record<string, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };

// What a person who can do nothing right now should know.
function waitingMessage(task: Task): string {
  switch (task.status) {
    case "todo":
      return "This task is not assigned to anyone yet.";
    case "assigned":
      return `Waiting for ${task.assignee?.fullName ?? "the assignee"} to start.`;
    case "pending_approval":
      return "Waiting for a manager's approval.";
    case "completed":
      return "This task is completed. Nothing more to do.";
    case "rejected":
      return `Waiting for ${task.assignee?.fullName ?? "the assignee"} to resume the work.`;
    default:
      return `${task.assignee?.fullName ?? "The assignee"} is working on it.`;
  }
}

// One task, the same in the administration and the field area. Which actions
// appear is decided by the tasks module (`task.allowed`), not by the area.
export function TaskView({ task, area, people }: { task: Task; area: Area; people?: Option[] }) {
  const { allowed } = task;
  const lastRejection = task.status === "rejected" ? task.history.findLast((entry) => entry.action === "rejected") : undefined;
  const lastBlock = task.status === "blocked" ? task.history.findLast((entry) => entry.action === "blocked") : undefined;
  const canAssign = allowed.assign && people !== undefined;
  const hasWork = (Object.keys(allowed) as (keyof typeof allowed)[]).some((key) => key !== "assign" && allowed[key]);
  const simple = (action: Parameters<typeof simpleTaskAction>[1]) => simpleTaskAction.bind(null, task.id, action);

  return (
    <Page
      title={task.title}
      crumbs={[
        area === "admin" ? { label: "Tasks", href: "/admin/tasks" } : { label: "Today", href: "/field" },
        { label: task.project.name, href: `/${area}/projects/${task.project.id}` },
      ]}>
      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Task status">
        <Text weight="semibold">{task.reference}</Text>
        <StatusBadge status={task.status} />
        {task.overdue ? <StatusBadge status="overdue" /> : null}
        <Text color="secondary">{task.completionPct} %</Text>
      </HStack>

      {lastRejection ? <Banner status="warning" title="Returned for correction" description={lastRejection.note ?? undefined} /> : null}
      {lastBlock ? <Banner status="error" title="Blocked" description={lastBlock.note ?? undefined} /> : null}

      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
        <Panel title="Next step">
          {allowed.start ? <ButtonForm action={simple("start")} label="Start task" variant="primary" /> : null}
          {allowed.resume ? <ButtonForm action={simple("resume")} label="Resume work" variant="primary" /> : null}
          {allowed.unblock ? <ButtonForm action={simple("unblock")} label="Unblock and continue" variant="primary" /> : null}
          {allowed.approve ? <ButtonForm action={simple("approve")} label="Approve" variant="primary" /> : null}
          {allowed.reject ? (
            <ReasonForm
              action={reasonTaskAction.bind(null, task.id, "reject")}
              label="What has to be corrected"
              button="Return for correction"
            />
          ) : null}
          {allowed.progress ? <ProgressForm action={reportProgressAction.bind(null, task.id)} /> : null}
          {allowed.complete ? (
            <>
              <Divider />
              <ButtonForm
                action={simple("complete")}
                label={task.requiresApproval ? "Submit for approval" : "Mark as done"}
                variant="primary"
              />
            </>
          ) : null}
          {allowed.block ? (
            <>
              <Divider />
              <ReasonForm
                action={reasonTaskAction.bind(null, task.id, "block")}
                label="What is blocking the work"
                button="Report a blocker"
              />
            </>
          ) : null}
          {canAssign && people ? (
            <>
              {hasWork ? <Divider /> : null}
              <AssignTaskForm action={assignTaskAction.bind(null, task.id)} people={people} reassign={task.assignee !== null} />
            </>
          ) : null}
          {!hasWork && !canAssign ? <Text color="secondary">{waitingMessage(task)}</Text> : null}
        </Panel>

        <Panel title="Details">
          <MetadataList>
            <MetadataListItem label="Project">
              <Link href={`/${area}/projects/${task.project.id}`}>{task.project.name}</Link>
            </MetadataListItem>
            {task.elevator ? <MetadataListItem label="Elevator">{task.elevator.reference}</MetadataListItem> : null}
            <MetadataListItem label="Assigned to">{task.assignee?.fullName ?? "Nobody yet"}</MetadataListItem>
            <MetadataListItem label="Due date">{formatDate(task.dueDate)}</MetadataListItem>
            <MetadataListItem label="Priority">{PRIORITY_LABEL[task.priority] ?? task.priority}</MetadataListItem>
            <MetadataListItem label="Approval">{task.requiresApproval ? "Needed when done" : "Not needed"}</MetadataListItem>
            {task.requiredForCompletion ? (
              <MetadataListItem label="Final completion">Must be done before the project is finished</MetadataListItem>
            ) : null}
            <MetadataListItem label="Created by">{task.createdByName}</MetadataListItem>
            {task.description ? <MetadataListItem label="Description">{task.description}</MetadataListItem> : null}
          </MetadataList>
        </Panel>
      </Grid>

      <Panel title="Progress notes and photos">
        {task.updates.length === 0 ? (
          <Text color="secondary">No notes or photos yet.</Text>
        ) : (
          <DataTable
            label="Progress notes of this task"
            density="compact"
            columns={[
              { key: "when", header: "When", minWidth: 150 },
              { key: "who", header: "Who", minWidth: 140 },
              { key: "note", header: "Note", minWidth: 220, grow: 3 },
              { key: "photos", header: "Photos", minWidth: 140 },
            ]}
            rows={task.updates.map((update) => ({
              id: update.id,
              cells: {
                when: dateTime.format(update.at),
                who: update.authorName,
                note: update.body,
                photos:
                  update.photos.length === 0 ? (
                    "—"
                  ) : (
                    <VStack gap={0}>
                      {update.photos.map((photo) => (
                        <Link key={photo.fileId} href={`/api/files/${photo.fileId}`} isExternalLink>
                          {photo.name}
                        </Link>
                      ))}
                    </VStack>
                  ),
              },
            }))}
          />
        )}
      </Panel>

      <Panel title="History">
        <DataTable
          label="History of this task"
          density="compact"
          columns={[
            { key: "when", header: "When", minWidth: 150 },
            { key: "who", header: "Who", minWidth: 140 },
            { key: "what", header: "Action", minWidth: 170 },
            { key: "note", header: "Details", minWidth: 200, grow: 2 },
          ]}
          rows={task.history.map((entry) => ({
            id: entry.id,
            cells: {
              when: dateTime.format(entry.at),
              who: entry.actorName,
              what: ACTION_LABEL[entry.action] ?? entry.action,
              note:
                [
                  entry.toAssigneeName ? `To ${entry.toAssigneeName}` : null,
                  entry.fromAssigneeName ? `from ${entry.fromAssigneeName}` : null,
                  entry.note,
                ]
                  .filter(Boolean)
                  .join(" ") || "—",
            },
          }))}
        />
      </Panel>
    </Page>
  );
}
