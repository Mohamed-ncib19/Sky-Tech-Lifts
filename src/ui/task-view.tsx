import { assignTaskAction, reasonTaskAction, reportProgressAction, simpleTaskAction } from "@/app/task-actions";
import type { Area } from "@/domain/areas";
import { priorityLabel, type TranslationKey } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import type { getTask } from "@/modules/tasks";
import { ActionDialog } from "./action-dialog";
import { EvidencePhoto } from "./completion-forms";
import { Banner, Collapsible, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { ButtonForm, type Option } from "./fields";
import { formatDate, formatDateTime } from "./format";
import { Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";
import { AssignTaskForm, ProgressForm, ReasonForm } from "./task-forms";
import { PercentBar } from "./task-progress";
import { DueToken, RecordRows } from "./work-lists";

type Task = Awaited<ReturnType<typeof getTask>>;

const ACTIONS = ["created", "assigned", "reassigned", "started", "progress_updated", "blocked", "unblocked", "submitted", "approved", "rejected", "resumed", "edited"];

type T = Awaited<ReturnType<typeof getTranslator>>["t"];

function waitingMessage(task: Task, t: T): string {
  const who = task.assignee?.fullName ?? t("tv.theAssignee");
  switch (task.status) {
    case "todo":
      return t("tv.wait.todo");
    case "assigned":
      return t("tv.wait.assigned", { who });
    case "pending_approval":
      return t("tv.wait.pending");
    case "completed":
      return t("tv.wait.completed");
    case "rejected":
      return t("tv.wait.rejected", { who });
    default:
      return t("tv.wait.working", { who });
  }
}

// One task, the same in the administration and the field area. Which actions
// appear is decided by the tasks module (`task.allowed`), not by the area.
export async function TaskView({ task, area, people }: { task: Task; area: Area; people?: Option[] }) {
  const { locale, t } = await getTranslator();
  const actionLabel = (action: string) => (ACTIONS.includes(action) ? t(`tv.action.${action}` as TranslationKey) : action);
  const { allowed } = task;
  const lastRejection = task.status === "rejected" ? task.history.findLast((entry) => entry.action === "rejected") : undefined;
  const lastBlock = task.status === "blocked" ? task.history.findLast((entry) => entry.action === "blocked") : undefined;
  const canAssign = allowed.assign && people !== undefined;
  const simple = (action: Parameters<typeof simpleTaskAction>[1]) => simpleTaskAction.bind(null, task.id, action);

  const main = allowed.start
    ? { action: simple("start"), label: t("tv.start"), hint: t("tv.startHint") }
    : allowed.resume
      ? { action: simple("resume"), label: t("tv.resume"), hint: t("tv.resumeHint") }
      : allowed.unblock
        ? { action: simple("unblock"), label: t("tv.unblock"), hint: t("tv.unblockHint") }
        : allowed.approve
          ? { action: simple("approve"), label: t("tv.approve"), hint: t("tv.approveHint") }
          : allowed.complete
            ? {
                action: simple("complete"),
                label: task.requiresApproval ? t("tv.submit") : t("tv.markDone"),
                hint: task.requiresApproval ? t("tv.submitHint") : t("tv.markDoneHint"),
              }
            : null;
  const hasOther = allowed.progress || allowed.block || allowed.reject || canAssign;

  return (
    <Page
      title={task.title}
      reference={task.reference}
      crumbs={[
        area === "admin" ? { label: t("nav.tasks"), href: "/admin/tasks" } : { label: t("nav.today"), href: "/field" },
        { label: task.project.name, href: `/${area}/projects/${task.project.id}` },
      ]}
      meta={
        <>
          <StatusBadge status={task.status} />
          {task.status === "completed" ? null : <DueToken date={task.dueDate} overdue={task.overdue} />}
          <Text color="secondary">{priorityLabel(task.priority, locale)}</Text>
        </>
      }>
      <PercentBar label={t("tv.progressLabel")} value={task.completionPct} />

      {lastRejection ? (
        <Banner status="warning" title={t("tv.action.rejected")} description={lastRejection.note ?? undefined} />
      ) : null}
      {lastBlock ? <Banner status="error" title={t("tv.action.blocked")} description={lastBlock.note ?? undefined} /> : null}

      <Panel title={t("common.nextStep")} isRegion>
        {main ? (
          <VStack gap={3}>
            <Text color="secondary">{main.hint}</Text>
            <ButtonForm action={main.action} label={main.label} variant="primary" size="lg" />
          </VStack>
        ) : !hasOther ? (
          <Text color="secondary">{waitingMessage(task, t)}</Text>
        ) : null}
        {hasOther ? (
          <HStack gap={2} wrap="wrap">
            {allowed.progress ? (
              <ActionDialog
                label={t("tv.update")}
                icon="camera"
                description={t("tv.updateDesc")}>
                <ProgressForm action={reportProgressAction.bind(null, task.id)} />
              </ActionDialog>
            ) : null}
            {allowed.reject ? (
              <ActionDialog
                label={t("tv.return")}
                description={t("tv.returnDesc")}>
                <ReasonForm
                  action={reasonTaskAction.bind(null, task.id, "reject")}
                  label={t("tv.returnReason")}
                  button={t("tv.return")}
                />
              </ActionDialog>
            ) : null}
            {allowed.block ? (
              <ActionDialog
                label={t("tv.block")}
                icon="problem"
                description={t("tv.blockDesc")}>
                <ReasonForm
                  action={reasonTaskAction.bind(null, task.id, "block")}
                  label={t("tv.blockReason")}
                  button={t("tv.block")}
                />
              </ActionDialog>
            ) : null}
            {canAssign && people ? (
              <ActionDialog
                label={task.assignee ? t("maint.reassignButton") : t("maint.assignButton")}
                icon="person"
                variant={task.assignee || main ? "secondary" : "primary"}
                description={task.assignee ? t("tv.nowWith", { name: task.assignee.fullName }) : t("tv.chooseWho")}>
                <AssignTaskForm action={assignTaskAction.bind(null, task.id)} people={people} reassign={task.assignee !== null} />
              </ActionDialog>
            ) : null}
          </HStack>
        ) : null}
      </Panel>

      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
        <Panel title={t("common.details")}>
          <MetadataList>
            <MetadataListItem label={t("col.project")}>
              <Link href={`/${area}/projects/${task.project.id}`}>{task.project.name}</Link>
            </MetadataListItem>
            {task.elevator ? <MetadataListItem label={t("col.elevator")}>{task.elevator.reference}</MetadataListItem> : null}
            <MetadataListItem label={t("task.filter.assignedTo")}>{task.assignee?.fullName ?? t("common.unassigned")}</MetadataListItem>
            <MetadataListItem label={t("col.due")}>{formatDate(task.dueDate, locale)}</MetadataListItem>
                        <MetadataListItem label={t("tv.approval")}>
              {task.requiresApproval ? t("tv.approvalNeeded") : t("tv.approvalNotNeeded")}
            </MetadataListItem>
            {task.requiredForCompletion ? (
              <MetadataListItem label={t("cv.title")}>
                {t("tf.required")}
              </MetadataListItem>
            ) : null}
            <MetadataListItem label={t("tv.createdBy")}>{task.createdByName}</MetadataListItem>
            {task.description ? <MetadataListItem label={t("project.description")}>{task.description}</MetadataListItem> : null}
          </MetadataList>
        </Panel>

        <Panel title={t("tv.notes")} isRegion>
          {task.updates.length === 0 ? (
            <Text color="secondary">{t("tv.notesEmpty")}</Text>
          ) : (
            <RecordRows
              label={t("tv.notesLabel")}
              rows={task.updates.map((update) => ({
                id: update.id,
                title: update.body,
                detail: (
                  <VStack gap={2}>
                    <Text type="supporting" color="secondary">
                      {update.authorName}, {formatDateTime(update.at, locale)}
                    </Text>
                    {update.photos.length > 0 ? (
                      <HStack gap={3} wrap="wrap" vAlign="start">
                        {update.photos.map((photo) => (
                          <EvidencePhoto key={photo.fileId} href={`/api/files/${photo.fileId}`} name={photo.name} detail={t("maint.photo")} />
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

      <Collapsible trigger={`${t("common.history")} (${task.history.length})`} defaultIsOpen={false}>
        <RecordRows
          label={t("common.history")}
          rows={task.history.map((entry) => ({
            id: entry.id,
            title: actionLabel(entry.action),
            detail: [
              `${entry.actorName}, ${formatDateTime(entry.at, locale)}`,
              [
                entry.toAssigneeName ? t("tv.to", { name: entry.toAssigneeName }) : null,
                entry.fromAssigneeName ? t("tv.from", { name: entry.fromAssigneeName }) : null,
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
