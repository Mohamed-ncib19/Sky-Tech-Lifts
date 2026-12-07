import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { listProjectActivity } from "@/modules/activity";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { listAssignableUsers } from "@/modules/identity";
import { listDocuments } from "@/modules/documents";
import { getProjectFinance } from "@/modules/finance";
import { listMaterialsOf } from "@/modules/inventory";
import { getHandover, getProject, listMilestones, listProjectStageHistory } from "@/modules/projects";
import { listProjectTasks, mayManageTasks } from "@/modules/tasks";
import { createTaskAction } from "@/app/task-actions";
import { ActionDialog } from "@/ui/action-dialog";
import { ActivityRows } from "@/ui/activity-rows";
import { ElevatorStatusForm } from "@/ui/completion-forms";
import { DataTable } from "@/ui/data-table";
import { Banner, Button, Grid, HStack, Link, MetadataList, MetadataListItem, Step, Stepper, Text, VStack, Section } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { formatDate, formatMoney } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { ElevatorForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { NextStep } from "@/ui/next-step";
import { MoveStageForm } from "@/ui/stage-forms";
import { NewTaskForm, TeamForm } from "@/ui/task-forms";
import { TaskProgress } from "@/ui/task-progress";
import { TaskTable } from "@/ui/task-table";
import { DueToken, RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";
import { addElevatorAction, addTeamMemberAction, moveStageAction, removeTeamMemberAction, setElevatorStatusAction } from "../actions";
import { DocumentsPanel, HandoverPanel, MaterialsPanel, MilestonesPanel, ProjectFinancePanel } from "../panels";

export const metadata: Metadata = { title: "Project" };

const TABS = ["overview", "milestones", "tasks", "team", "elevators", "documents", "materials", "finance", "completion", "handover", "activity"] as const;
type TabKey = (typeof TABS)[number];
const ROLE_LABEL = { chief: "Chief", manager: "Manager", technician: "Technician" } as const;

// One project, one part at a time (?tab=…). The header says where the project
// stands and what it needs next; every form opens from a button.
export default async function ProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const fr = locale === "fr";
  const roleLabelMap = fr
    ? ({ chief: "Chef de chantier", manager: "Chef de projet", technician: "Technicien" } as const)
    : ROLE_LABEL;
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
          label: `${person.fullName} (${person.roles.join(", ") || t("pages.employees.noRole")})`,
        }))
      : [];
  const stageIndex = Math.max(
    0,
    project.stages.findIndex((stage) => stage.key === project.stage.key),
  );
  const stageHistory = await listProjectStageHistory(session.ctx, id);
  const activity = tab === "activity" ? await listProjectActivity(session.ctx, id) : [];
  // Each part is read only when its tab is open.
  const seesMaterials = can(session.ctx, "inventory.manage") || can(session.ctx, "project.view_all") || can(session.ctx, "finance.view");
  const seesFinance = can(session.ctx, "finance.view");
  const [milestones, documents, materials, finance, handover] = await Promise.all([
    tab === "milestones" ? listMilestones(session.ctx, id) : null,
    tab === "documents" ? listDocuments(session.ctx, { projectId: id }) : null,
    tab === "materials" && seesMaterials ? listMaterialsOf(session.ctx, { projectId: id }) : null,
    tab === "finance" ? getProjectFinance(session.ctx, id) : null,
    tab === "handover" ? getHandover(session.ctx, id) : null,
  ]);
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");
  const base = `/admin/projects/${project.id}`;
  const chief = project.team.find((member) => member.role === "chief");
  const isOpen = ["draft", "active", "on_hold"].includes(project.status);
  const awaitsReview = project.status === "pending_final_approval";
  const completedTasks = tasks.filter((task) => task.status === "completed").length;
  const toApprove = tasks.filter((task) => task.status === "pending_approval").length;

  const newTask = canManageTasks ? (
    <ActionDialog
      label={fr ? "Nouvelle tâche" : "New task"}
      icon="add"
      variant={awaitsReview ? "secondary" : "primary"}
      description={fr ? "Un titre suffit. Les détails peuvent suivre." : "A title is enough. The rest can follow."}>
      <NewTaskForm action={createTaskAction.bind(null, project.id)} people={people} />
    </ActionDialog>
  ) : null;

  return (
    <Page title={project.name} reference={project.reference} crumbs={[{ label: t("pages.projects.title"), href: "/admin/projects" }]} actions={newTask}>
      {created ? <Banner status="success" title={fr ? `Projet ${project.reference} créé.` : `Project ${project.reference} created.`} /> : null}

      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Project status">
        <StatusBadge status={project.status} />
        {project.status === "completed" ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
        <Text color="secondary">
          {chief ? `${t("col.chief")}: ${chief.fullName}` : fr ? "Aucun chef assigné" : "No chief yet"}
        </Text>
      </HStack>

      {awaitsReview ? (
        <NextStep
          isMine={project.canMoveStage}
          title={fr ? "La réception finale attend une décision" : "The final completion waits for a decision"}
          text={fr ? "Le chef de chantier a soumis le rapport de réception avec photos." : "The chief has submitted the completion report with photos."}
          action={tab === "completion" ? undefined : { label: fr ? "Examiner la réception" : "Review final completion", href: `${base}/completion` }}
        />
      ) : isOpen && !chief && project.canAssign ? (
        <NextStep
          isMine
          title={fr ? "Aucun chef de chantier sur ce projet" : "Nobody leads this project on site"}
          text={fr ? "Assignez un chef de chantier : lui seul peut soumettre la réception finale." : "Assign a chief: only the chief can submit the final completion."}
          action={tab === "team" ? undefined : { label: fr ? "Assigner un chef" : "Assign a chief", href: `${base}?tab=team` }}
        />
      ) : toApprove > 0 && canManageTasks ? (
        <NextStep
          isMine
          title={
            fr
              ? `${toApprove} tâche(s) en attente de validation`
              : toApprove === 1
                ? "1 task waits for your approval"
                : `${toApprove} tasks wait for your approval`
          }
          text={fr ? "Approuvez le travail terminé ou renvoyez-le avec un commentaire." : "Approve the work done, or return it with a note."}
          action={tab === "tasks" ? undefined : { label: fr ? "Vérifier les tâches" : "Review tasks", href: `${base}?tab=tasks` }}
        />
      ) : null}

      <Section role="region" aria-label={t("col.stage")} padding={4}>
        <VStack gap={4}>
          <Stepper activeStep={stageIndex} label={fr ? "Étapes du projet" : "Project stages"} density="compact" indicatorPosition="on-track">
            {project.stages.map((stage, index) => (
              <Step key={stage.key} step={index} label={stage.label} />
            ))}
          </Stepper>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text color="secondary">
              {fr ? "Étape actuelle :" : "Now in:"} {project.stage.label}
            </Text>
            {project.canMoveStage ? (
              <ActionDialog
                label={fr ? "Changer d'étape" : "Move to another stage"}
                title={fr ? "Changer l'étape du projet" : "Move the project to another stage"}
                description={
                  fr
                    ? `Actuellement : ${project.stage.label}. Le passage est conservé dans l'historique.`
                    : `Now in: ${project.stage.label}. The move is kept in the stage history.`
                }
                variant="secondary"
                size="sm">
                <MoveStageForm
                  action={moveStageAction.bind(null, project.id)}
                  stages={project.stages.filter((stage) => stage.id !== project.stage.id).map((stage) => ({ value: stage.id, label: stage.label }))}
                />
              </ActionDialog>
            ) : null}
            <ActionDialog label={fr ? "Historique des étapes" : "Stage history"} title={fr ? "Historique des étapes" : "Stage history"} variant="ghost" size="sm">
              <RecordRows
                label={fr ? "Historique des étapes" : "Stage history"}
                rows={stageHistory.map((line) => ({
                  id: line.id,
                  title: line.fromLabel
                    ? `${line.fromLabel} → ${line.toLabel}`
                    : fr
                      ? `Démarré à ${line.toLabel}`
                      : `Started in ${line.toLabel}`,
                  detail: (
                    <VStack gap={0}>
                      <Text type="supporting" color="secondary">
                        {formatDate(line.at, locale)}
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
      </Section>

      <PageTabs
        label={fr ? "Sections du projet" : "Parts of the project"}
        value={tab}
        tabs={[
          { value: "overview", label: t("nav.overview"), href: base },
          { value: "tasks", label: t("nav.tasks"), href: `${base}?tab=tasks`, count: tasks.length },
          { value: "elevators", label: t("nav.elevators"), href: `${base}?tab=elevators`, count: project.elevators.length },
          ...(awaitsReview ? [{ value: "completion", label: fr ? "Réception finale" : "Final completion", href: `${base}?tab=completion` }] : []),
          { value: "team", label: fr ? "Équipe" : "Team", href: `${base}?tab=team`, count: project.team.length },
          { value: "documents", label: "Documents", href: `${base}?tab=documents` },
          ...(seesFinance ? [{ value: "finance", label: t("nav.finance"), href: `${base}?tab=finance` }] : []),
          { value: "milestones", label: fr ? "Jalons" : "Milestones", href: `${base}?tab=milestones` },
          ...(seesMaterials ? [{ value: "materials", label: t("col.materials"), href: `${base}?tab=materials` }] : []),
          ...(awaitsReview ? [] : [{ value: "completion", label: fr ? "Réception finale" : "Final completion", href: `${base}?tab=completion` }]),
          ...(project.status === "completed" ? [{ value: "handover", label: fr ? "Remise client" : "Handover", href: `${base}?tab=handover` }] : []),
          { value: "activity", label: fr ? "Activité" : "Activity", href: `${base}?tab=activity` },
        ]}
      />

      {tab === "overview" ? (
        <>
          <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
            <Panel title={t("common.details")}>
              <MetadataList>
                <MetadataListItem label={t("col.customer")}>
                  {seesCustomers ? (
                    <Link href={`/admin/customers/${project.customer.id}`}>{project.customer.name}</Link>
                  ) : (
                    project.customer.name
                  )}
                </MetadataListItem>
                <MetadataListItem label={t("col.buildings")}>{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
                <MetadataListItem label={t("col.stage")}>{project.stage.label}</MetadataListItem>
                <MetadataListItem label={fr ? "Date de début" : "Start date"}>{formatDate(project.startDate, locale)}</MetadataListItem>
                <MetadataListItem label={t("col.expectedEnd")}>{formatDate(project.expectedEndDate, locale)}</MetadataListItem>
                {project.contractValue !== null ? (
                  <MetadataListItem label={fr ? "Montant du contrat" : "Contract value"}>
                    {formatMoney(project.contractValue, project.currency)}
                  </MetadataListItem>
                ) : null}
                {project.description ? <MetadataListItem label="Description">{project.description}</MetadataListItem> : null}
              </MetadataList>
            </Panel>
            <Panel title={fr ? "Avancement" : "Progress"} actions={<Link href={`${base}?tab=tasks`}>{fr ? "Voir les tâches" : "Open tasks"}</Link>}>
              <VStack gap={4}>
                <TaskProgress label={fr ? "Tâches terminées" : "Tasks completed"} completed={completedTasks} total={tasks.length} />
                <MetadataList>
                  <MetadataListItem label={t("col.chief")}>{chief?.fullName ?? t("common.unassigned")}</MetadataListItem>
                  <MetadataListItem label={fr ? "Équipe" : "Team"}>
                    {fr ? `${project.team.length} membre(s)` : project.team.length === 1 ? "1 person" : `${project.team.length} people`}
                  </MetadataListItem>
                  <MetadataListItem label={t("col.elevators")}>{project.elevators.length}</MetadataListItem>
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
            title={t("pages.tasks.emptyTitle")}
            description={
              canManageTasks
                ? fr
                  ? "Créez la première tâche avec Nouvelle tâche : un titre suffit."
                  : "Create the first one with New task: a title is enough."
                : fr
                  ? "Les tâches apparaissent ici une fois créées."
                  : "Tasks appear here once they are created."
            }
          />
        ) : (
          <Panel title={t("nav.tasks")}>
            <TaskTable label={t("nav.tasks")} tasks={tasks} area="admin" showProject={false} />
          </Panel>
        )
      ) : null}

      {tab === "team" ? (
        <Panel
          title={fr ? "Équipe" : "Team"}
          actions={
            project.canAssign ? (
              <ActionDialog
                label={fr ? "Ajouter un membre" : "Add a person"}
                icon="person"
                size="sm"
                description={fr ? "Choisissez la personne et son rôle sur ce projet." : "Choose the person and their role on this project."}>
                <TeamForm action={addTeamMemberAction.bind(null, project.id)} people={people} />
              </ActionDialog>
            ) : null
          }>
          {project.team.length === 0 ? (
            <Text color="secondary">
              {fr
                ? "Aucun membre affecté pour le moment."
                : `Nobody is assigned yet. ${project.canAssign ? "Add the chief and the technicians with Add a person." : ""}`}
            </Text>
          ) : (
            <DataTable
              label={fr ? "Équipe du projet" : "Team of this project"}
              density="compact"
              columns={[
                { key: "person", header: fr ? "Membre" : "Person", minWidth: 180, grow: 2 },
                { key: "role", header: fr ? "Rôle sur le projet" : "Role on the project", minWidth: 150 },
                { key: "since", header: fr ? "Depuis" : "Since", minWidth: 120 },
                ...(project.canAssign ? [{ key: "remove", header: t("common.remove"), minWidth: 220 }] : []),
              ]}
              rows={project.team.map((member) => ({
                id: member.id,
                cells: {
                  person: <Text weight="semibold">{member.fullName}</Text>,
                  role: roleLabelMap[member.role],
                  since: formatDate(member.assignedAt, locale),
                  remove: (
                    <ButtonForm
                      action={removeTeamMemberAction.bind(null, project.id, member.id)}
                      label={`${t("common.remove")} ${member.fullName}`}
                    />
                  ),
                },
              }))}
            />
          )}
          {project.pastTeam.length > 0 ? (
            <Text type="supporting" color="secondary">
              {fr ? "Anciens membres : " : "Left the team: "}
              {project.pastTeam
                .map((member) => `${member.fullName} (${roleLabelMap[member.role]}, ${fr ? "jusqu'au" : "until"} ${formatDate(member.endedAt, locale)})`)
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

      {tab === "milestones" && milestones ? <MilestonesPanel projectId={project.id} data={milestones} /> : null}
      {tab === "documents" && documents ? (
        <DocumentsPanel documents={documents} mayUpload={can(session.ctx, "document.upload")} target={{ projectId: project.id }} path={base} />
      ) : null}
      {tab === "materials" && materials ? <MaterialsPanel materials={materials} /> : null}
      {tab === "finance" && finance ? <ProjectFinancePanel finance={finance} /> : null}
      {tab === "handover" && handover ? <HandoverPanel projectId={project.id} data={handover} /> : null}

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
