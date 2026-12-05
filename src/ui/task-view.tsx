import { reasonTaskAction, reportProgressAction, simpleTaskAction, assignTaskAction } from "@/app/task-actions";
import type { Area } from "@/domain/areas";
import type { getTask } from "@/modules/tasks";
import { ActionDialog } from "./action-dialog";
import { EvidencePhoto } from "./completion-forms";
import { Banner, Collapsible, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { ButtonForm, type Option } from "./fields";
import { formatDate } from "./format";
import { Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";
import { AssignTaskForm, ProgressForm, ReasonForm } from "./task-forms";
import { PercentBar } from "./task-progress";
import { DueToken, RecordRows } from "./work-lists";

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
// The screen shows one main action; everything else opens from a smaller button.
export function TaskView({ task, area, people }: { task: Task; area: Area; people?: Option[] }) {
  const { allowed } = task;
  const lastRejection = task.status === "rejected" ? task.history.findLast((entry) => entry.action === "rejected") : undefined;
  const lastBlock = task.status === "blocked" ? task.history.findLast((entry) => entry.action === "blocked") : undefined;
  const canAssign = allowed.assign && people !== undefined;
  const simple = (action: Parameters<typeof simpleTaskAction>[1]) => simpleTaskAction.bind(null, task.id, action);

  // The one thing to do now, and the sentence that explains it.
  const main = allowed.start
    ? { action: simple("start"), label: "Start task", hint: "Start when you begin the work. The team sees it at once." }
    : allowed.resume
      ? { action: simple("resume"), label: "Resume work", hint: "Read what has to be corrected, then resume the work." }
      : allowed.unblock
        ? { action: simple("unblock"), label: "Unblock and continue", hint: "Unblock as soon as the work can continue." }
        : allowed.approve
          ? { action: simple("approve"), label: "Approve", hint: "Check the notes and photos, then approve the work or return it." }
          : allowed.complete
            ? {
                action: simple("complete"),
                label: task.requiresApproval ? "Submit for approval" : "Mark as done",
                hint: task.requiresApproval
                  ? "Add progress and photos as you go. Submit when the work is finished: a manager then approves it."
                  : "Add progress and photos as you go. Mark the task as done when the work is finished.",
              }
            : null;
  const hasOther = allowed.progress || allowed.block || allowed.reject || canAssign;

  return (
    <Page
      title={task.title}
      crumbs={[
        area === "admin" ? { label: "Tasks", href: "/admin/tasks" } : { label: "Today", href: "/field" },
        { label: task.project.name, href: `/${area}/projects/${task.project.id}` },
      ]}>
      <VStack gap={2}>
        <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Task status">
          <Text weight="semibold">{task.reference}</Text>
          <StatusBadge status={task.status} />
          {task.status === "completed" ? null : <DueToken date={task.dueDate} overdue={task.overdue} />}
        </HStack>
        <PercentBar label="Progress of the task" value={task.completionPct} />
      </VStack>

      {lastRejection ? <Banner status="warning" title="Returned for correction" description={lastRejection.note ?? undefined} /> : null}
      {lastBlock ? <Banner status="error" title="Blocked" description={lastBlock.note ?? undefined} /> : null}

      <Panel title="Next step" isRegion>
        {main ? (
          <VStack gap={3}>
            <Text color="secondary">{main.hint}</Text>
            <ButtonForm action={main.action} label={main.label} variant="primary" size="lg" />
          </VStack>
        ) : !hasOther ? (
          <Text color="secondary">{waitingMessage(task)}</Text>
        ) : null}
        {hasOther ? (
          <HStack gap={2} wrap="wrap">
            {allowed.progress ? (
              <ActionDialog
                label="Update progress"
                icon="camera"
                description="A percentage, a note or photos: any of the three is enough.">
                <ProgressForm action={reportProgressAction.bind(null, task.id)} />
              </ActionDialog>
            ) : null}
            {allowed.reject ? (
              <ActionDialog label="Return for correction" description="The assignee is told what to fix and resumes the work.">
                <ReasonForm
                  action={reasonTaskAction.bind(null, task.id, "reject")}
                  label="What has to be corrected"
                  button="Return for correction"
                />
              </ActionDialog>
            ) : null}
            {allowed.block ? (
              <ActionDialog label="Report a blocker" icon="problem" description="The managers of the project are told at once.">
                <ReasonForm action={reasonTaskAction.bind(null, task.id, "block")} label="What is blocking the work" button="Report a blocker" />
              </ActionDialog>
            ) : null}
            {canAssign && people ? (
              <ActionDialog
                label={task.assignee ? "Reassign" : "Assign"}
                icon="person"
                variant={task.assignee || main ? "secondary" : "primary"}
                description={task.assignee ? `Now with ${task.assignee.fullName}.` : "Choose who does this task."}>
                <AssignTaskForm action={assignTaskAction.bind(null, task.id)} people={people} reassign={task.assignee !== null} />
              </ActionDialog>
            ) : null}
          </HStack>
        ) : null}
      </Panel>

      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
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

        <Panel title="Progress notes and photos" isRegion>
          {task.updates.length === 0 ? (
            <Text color="secondary">No notes or photos yet.</Text>
          ) : (
            <RecordRows
              label="Progress notes of this task"
              rows={task.updates.map((update) => ({
                id: update.id,
                title: update.body,
                detail: (
                  <VStack gap={2}>
                    <Text type="supporting" color="secondary">
                      {update.authorName}, {dateTime.format(update.at)}
                    </Text>
                    {update.photos.length > 0 ? (
                      <HStack gap={3} wrap="wrap" vAlign="start">
                        {update.photos.map((photo) => (
                          <EvidencePhoto key={photo.fileId} href={`/api/files/${photo.fileId}`} name={photo.name} detail="Photo" />
                        ))}
                      </HStack>
                    ) : null}
                  </VStack>
                ),
              }))}
            />
          )}
        </Panel>
      </Grid>

      <Collapsible trigger={`History (${task.history.length})`} defaultIsOpen={false}>
        <RecordRows
          label="History of this task"
          rows={task.history.map((entry) => ({
            id: entry.id,
            title: ACTION_LABEL[entry.action] ?? entry.action,
            detail: [
              `${entry.actorName}, ${dateTime.format(entry.at)}`,
              [
                entry.toAssigneeName ? `To ${entry.toAssigneeName}` : null,
                entry.fromAssigneeName ? `from ${entry.fromAssigneeName}` : null,
                entry.note,
              ]
                .filter(Boolean)
                .join(" "),
            ]
              .filter(Boolean)
              .join(". "),
          }))}
        />
      </Collapsible>
    </Page>
  );
}
