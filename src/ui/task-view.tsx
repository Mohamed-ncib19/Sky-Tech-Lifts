import { assignTaskAction, reasonTaskAction, reportProgressAction, simpleTaskAction } from "@/app/task-actions";
import type { Area } from "@/domain/areas";
import { priorityLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import type { Locale } from "@/i18n/types";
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

const ACTION_LABEL_EN: Record<string, string> = {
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

const ACTION_LABEL_FR: Record<string, string> = {
  created: "Créée",
  assigned: "Assignée",
  reassigned: "Réassignée",
  started: "Démarrée",
  progress_updated: "Avancement mis à jour",
  blocked: "Bloquée",
  unblocked: "Débloquée",
  submitted: "Soumise",
  approved: "Approuvée",
  rejected: "Renvoyée pour correction",
  resumed: "Reprise",
  edited: "Modifiée",
};

function waitingMessage(task: Task, locale: Locale): string {
  const fr = locale === "fr";
  const who = task.assignee?.fullName ?? (fr ? "l'intervenant" : "the assignee");
  switch (task.status) {
    case "todo":
      return fr ? "Cette tâche n'est encore assignée à personne." : "This task is not assigned to anyone yet.";
    case "assigned":
      return fr ? `En attente que ${who} démarre le travail.` : `Waiting for ${who} to start.`;
    case "pending_approval":
      return fr ? "En attente de validation par un responsable." : "Waiting for a manager's approval.";
    case "completed":
      return fr ? "Cette tâche est terminée." : "This task is completed. Nothing more to do.";
    case "rejected":
      return fr ? `En attente que ${who} reprenne les corrections.` : `Waiting for ${who} to resume the work.`;
    default:
      return fr ? `${who} travaille actuellement sur cette tâche.` : `${who} is working on it.`;
  }
}

// One task, the same in the administration and the field area. Which actions
// appear is decided by the tasks module (`task.allowed`), not by the area.
export async function TaskView({ task, area, people }: { task: Task; area: Area; people?: Option[] }) {
  const { locale, t } = await getTranslator();
  const fr = locale === "fr";
  const actionLabels = fr ? ACTION_LABEL_FR : ACTION_LABEL_EN;
  const { allowed } = task;
  const lastRejection = task.status === "rejected" ? task.history.findLast((entry) => entry.action === "rejected") : undefined;
  const lastBlock = task.status === "blocked" ? task.history.findLast((entry) => entry.action === "blocked") : undefined;
  const canAssign = allowed.assign && people !== undefined;
  const simple = (action: Parameters<typeof simpleTaskAction>[1]) => simpleTaskAction.bind(null, task.id, action);

  const main = allowed.start
    ? {
        action: simple("start"),
        label: fr ? "Démarrer la tâche" : "Start task",
        hint: fr
          ? "Démarrez dès que vous commencez l'intervention. L'équipe le voit immédiatement."
          : "Start when you begin the work. The team sees it at once.",
      }
    : allowed.resume
      ? {
          action: simple("resume"),
          label: fr ? "Reprendre le travail" : "Resume work",
          hint: fr
            ? "Lisez les corrections demandées ci-dessous puis reprenez le travail."
            : "Read what has to be corrected, then resume the work.",
        }
      : allowed.unblock
        ? {
            action: simple("unblock"),
            label: fr ? "Débloquer et continuer" : "Unblock and continue",
            hint: fr ? "Débloquez dès que le travail peut reprendre." : "Unblock as soon as the work can continue.",
          }
        : allowed.approve
          ? {
              action: simple("approve"),
              label: fr ? "Approuver" : "Approve",
              hint: fr
                ? "Vérifiez les notes et photos, puis validez le travail ou renvoyez-le."
                : "Check the notes and photos, then approve the work or return it.",
            }
          : allowed.complete
            ? {
                action: simple("complete"),
                label: task.requiresApproval
                  ? fr
                    ? "Soumettre pour validation"
                    : "Submit for approval"
                  : fr
                    ? "Marquer comme terminée"
                    : "Mark as done",
                hint: task.requiresApproval
                  ? fr
                    ? "Ajoutez l'avancement et des photos au fur et à mesure, puis soumettez à la fin."
                    : "Add progress and photos as you go. Submit when the work is finished: a manager then approves it."
                  : fr
                    ? "Ajoutez l'avancement et des photos, puis marquez la tâche terminée."
                    : "Add progress and photos as you go. Mark the task as done when the work is finished.",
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
      ]}>
      <VStack gap={2}>
        <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Task status">
          <StatusBadge status={task.status} />
          {task.status === "completed" ? null : <DueToken date={task.dueDate} overdue={task.overdue} />}
        </HStack>
        <PercentBar label={fr ? "Avancement de la tâche" : "Progress of the task"} value={task.completionPct} />
      </VStack>

      {lastRejection ? (
        <Banner status="warning" title={fr ? "Renvoyée pour correction" : "Returned for correction"} description={lastRejection.note ?? undefined} />
      ) : null}
      {lastBlock ? <Banner status="error" title={fr ? "Bloquée" : "Blocked"} description={lastBlock.note ?? undefined} /> : null}

      <Panel title={t("common.nextStep")} isRegion>
        {main ? (
          <VStack gap={3}>
            <Text color="secondary">{main.hint}</Text>
            <ButtonForm action={main.action} label={main.label} variant="primary" size="lg" />
          </VStack>
        ) : !hasOther ? (
          <Text color="secondary">{waitingMessage(task, locale)}</Text>
        ) : null}
        {hasOther ? (
          <HStack gap={2} wrap="wrap">
            {allowed.progress ? (
              <ActionDialog
                label={fr ? "Mettre à jour l'avancement" : "Update progress"}
                icon="camera"
                description={fr ? "Un pourcentage, une note ou des photos : un seul suffit." : "A percentage, a note or photos: any of the three is enough."}>
                <ProgressForm action={reportProgressAction.bind(null, task.id)} />
              </ActionDialog>
            ) : null}
            {allowed.reject ? (
              <ActionDialog
                label={fr ? "Renvoyer pour correction" : "Return for correction"}
                description={fr ? "L'intervenant est prévenu de ce qu'il faut corriger." : "The assignee is told what to fix and resumes the work."}>
                <ReasonForm
                  action={reasonTaskAction.bind(null, task.id, "reject")}
                  label={fr ? "Ce qui doit être corrigé" : "What has to be corrected"}
                  button={fr ? "Renvoyer pour correction" : "Return for correction"}
                />
              </ActionDialog>
            ) : null}
            {allowed.block ? (
              <ActionDialog
                label={fr ? "Signaler un blocage" : "Report a blocker"}
                icon="problem"
                description={fr ? "Les responsables du projet sont alertés immédiatement." : "The managers of the project are told at once."}>
                <ReasonForm
                  action={reasonTaskAction.bind(null, task.id, "block")}
                  label={fr ? "Cause du blocage" : "What is blocking the work"}
                  button={fr ? "Signaler le blocage" : "Report a blocker"}
                />
              </ActionDialog>
            ) : null}
            {canAssign && people ? (
              <ActionDialog
                label={task.assignee ? (fr ? "Réassigner" : "Reassign") : fr ? "Assigner" : "Assign"}
                icon="person"
                variant={task.assignee || main ? "secondary" : "primary"}
                description={
                  task.assignee
                    ? fr
                      ? `Actuellement assignée à ${task.assignee.fullName}.`
                      : `Now with ${task.assignee.fullName}.`
                    : fr
                      ? "Choisissez qui réalise cette tâche."
                      : "Choose who does this task."
                }>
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
            <MetadataListItem label={fr ? "Assignée à" : "Assigned to"}>{task.assignee?.fullName ?? t("common.unassigned")}</MetadataListItem>
            <MetadataListItem label={t("col.due")}>{formatDate(task.dueDate, locale)}</MetadataListItem>
            <MetadataListItem label={fr ? "Priorité" : "Priority"}>{priorityLabel(task.priority, locale)}</MetadataListItem>
            <MetadataListItem label={fr ? "Validation" : "Approval"}>
              {task.requiresApproval ? (fr ? "Requise à la fin" : "Needed when done") : fr ? "Non requise" : "Not needed"}
            </MetadataListItem>
            {task.requiredForCompletion ? (
              <MetadataListItem label={fr ? "Réception finale" : "Final completion"}>
                {fr ? "Obligatoire avant de clôturer le projet" : "Must be done before the project is finished"}
              </MetadataListItem>
            ) : null}
            <MetadataListItem label={fr ? "Créée par" : "Created by"}>{task.createdByName}</MetadataListItem>
            {task.description ? <MetadataListItem label="Description">{task.description}</MetadataListItem> : null}
          </MetadataList>
        </Panel>

        <Panel title={fr ? "Notes d'avancement et photos" : "Progress notes and photos"} isRegion>
          {task.updates.length === 0 ? (
            <Text color="secondary">{fr ? "Aucune note ni photo pour le moment." : "No notes or photos yet."}</Text>
          ) : (
            <RecordRows
              label={fr ? "Notes d'avancement" : "Progress notes of this task"}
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

      <Collapsible trigger={`${t("common.history")} (${task.history.length})`} defaultIsOpen={false}>
        <RecordRows
          label={t("common.history")}
          rows={task.history.map((entry) => ({
            id: entry.id,
            title: actionLabels[entry.action] ?? entry.action,
            detail: [
              `${entry.actorName}, ${formatDateTime(entry.at, locale)}`,
              [
                entry.toAssigneeName ? `${fr ? "Vers" : "To"} ${entry.toAssigneeName}` : null,
                entry.fromAssigneeName ? `${fr ? "depuis" : "from"} ${entry.fromAssigneeName}` : null,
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
