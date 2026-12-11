import { labelFor, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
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
import { Banner, Button, Grid, HStack, Link, MetadataList, MetadataListItem, Step, Stepper, Text, Token, VStack } from "@/ui/ds";
import { ConfirmAction } from "@/ui/fields";
import { formatDate, formatMoney } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { NextStep } from "@/ui/next-step";
import { PageTabs } from "@/ui/page-tabs";
import { ElevatorForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { MoveStageForm } from "@/ui/stage-forms";
import { StatusBadge } from "@/ui/status-badge";
import { NewTaskForm, TeamForm } from "@/ui/task-forms";
import { TaskProgress } from "@/ui/task-progress";
import { TaskTable } from "@/ui/task-table";
import { DueToken, RecordRows } from "@/ui/work-lists";
import { DonutBreakdown } from "@/ui/charts";
import { IconDisc, type DiscColor } from "@/ui/dashboard-widgets";
import { type IconKey } from "@/ui/icons";
import { orNotFound } from "../../form-helpers";
import { addElevatorAction, addTeamMemberAction, moveStageAction, removeTeamMemberAction, setElevatorStatusAction } from "../actions";
import { DocumentsPanel, HandoverPanel, MaterialsPanel, MilestonesPanel, ProjectFinancePanel } from "../panels";

export const generateMetadata = pageTitle("meta.project");

// The overview: the project's figures and stages beside its team and papers.
const MAIN_AND_SIDE = "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]";
const RECENT_DOCUMENTS = 4;

const TABS = ["overview", "tasks", "elevators", "documents", "finance", "milestones", "materials", "completion", "handover", "activity"] as const;
type TabKey = (typeof TABS)[number];

// One project (docs/PAGE_BY_PAGE_REDESIGN.md, /admin/projects/[id]). The header
// says where it stands; the strip under it says what it needs next; the stage
// panel shows the landings and moves it; the tabs hold one part at a time
// (?tab=…). The team lives on the overview, next to the progress it explains.
export default async function ProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const { created, tab: requested } = await searchParams;
  // "team" was a tab of its own; old links land on the overview, where it now lives.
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
  // Each part is read only when its tab is open.
  const seesMaterials = can(session.ctx, "inventory.manage") || can(session.ctx, "project.view_all") || can(session.ctx, "finance.view");
  const seesFinance = can(session.ctx, "finance.view");
  const mayInvoice = can(session.ctx, "finance.manage");
  const [stageHistory, activity, milestones, documents, materials, finance, handover] = await Promise.all([
    listProjectStageHistory(session.ctx, id),
    tab === "activity" ? listProjectActivity(session.ctx, id) : [],
    tab === "milestones" ? listMilestones(session.ctx, id) : null,
    tab === "documents" || tab === "overview" ? listDocuments(session.ctx, { projectId: id }) : null,
    tab === "materials" && seesMaterials ? listMaterialsOf(session.ctx, { projectId: id }) : null,
    tab === "finance" && seesFinance ? getProjectFinance(session.ctx, id) : null,
    tab === "handover" ? getHandover(session.ctx, id) : null,
  ]);
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");
  const base = `/admin/projects/${project.id}`;
  const chief = project.team.find((member) => member.role === "chief");
  const isOpen = ["draft", "active", "on_hold"].includes(project.status);
  const awaitsReview = project.status === "pending_final_approval";
  const completedTasks = tasks.filter((task) => task.status === "completed").length;
  const toApprove = tasks.filter((task) => task.status === "pending_approval").length;
  const role = (key: string) => labelFor("teamRole", key, locale);
  // Prices come back from the module only for those who may see money.
  const showPrices = project.canEdit || project.elevators.some((elevator) => elevator.unitPrice !== null);

  // What moves the project forward now, from its state (one at a time).
  const next = awaitsReview
    ? {
        isMine: project.canMoveStage,
        title: t("project.next.reviewTitle"),
        text: t("project.next.reviewText"),
        action: tab === "completion" ? undefined : { label: t("project.next.reviewAction"), href: `${base}/completion` },
      }
    : isOpen && !chief && project.canAssign
      ? {
          isMine: true,
          title: t("project.next.chiefTitle"),
          text: t("project.next.chiefText"),
          action: tab === "overview" ? undefined : { label: t("project.next.chiefAction"), href: base },
        }
      : toApprove > 0 && canManageTasks
        ? {
            isMine: true,
            title: toApprove === 1 ? t("project.next.approveOne") : t("project.next.approveMany", { count: toApprove }),
            text: t("project.next.approveText"),
            action: tab === "tasks" ? undefined : { label: t("project.next.approveAction"), href: `${base}?tab=tasks` },
          }
        : null;

  // One primary action on the page: the next step's, else "New task".
  const newTask = canManageTasks ? (
    <ActionDialog label={t("project.newTask")} icon="add" variant={next ? "secondary" : "primary"} description={t("project.newTaskDesc")}>
      <NewTaskForm action={createTaskAction.bind(null, project.id)} people={people} />
    </ActionDialog>
  ) : null;

  // The stage history and the move, offered beside the stepper and the stage list alike.
  const stageActions = (
    <HStack gap={2} wrap="wrap">
      <ActionDialog label={t("project.stage.history")} variant="ghost" size="sm">
        <RecordRows
          label={t("project.stage.history")}
          rows={stageHistory.map((line) => ({
            id: line.id,
            title: line.fromLabel ? `${line.fromLabel} → ${line.toLabel}` : t("project.stage.started", { stage: line.toLabel }),
            detail: (
              <VStack gap={0}>
                <Text type="supporting" color="secondary">
                  {[formatDate(line.at, locale), line.actorName].filter(Boolean).join(", ")}
                </Text>
                {line.note ? <Text>{line.note}</Text> : null}
              </VStack>
            ),
          }))}
        />
      </ActionDialog>
      {project.canMoveStage ? (
        <ActionDialog
          label={t("project.stage.move")}
          title={t("project.stage.moveTitle")}
          description={t("project.stage.moveDesc", { stage: project.stage.label })}
          variant="secondary"
          size="sm">
          <MoveStageForm
            action={moveStageAction.bind(null, project.id)}
            stages={project.stages.filter((stage) => stage.id !== project.stage.id).map((stage) => ({ value: stage.id, label: stage.label }))}
          />
        </ActionDialog>
      ) : null}
    </HStack>
  );
  // The four figures at the top of the overview.
  type Figure = { icon: IconKey; color: DiscColor; label: string; value: string };
  const lastFigure: Figure =
    project.contractValue !== null
      ? { icon: "finance", color: "green", label: t("project.contractValue"), value: formatMoney(project.contractValue, project.currency) }
      : { icon: "tasks", color: "purple", label: t("project.tasksDone"), value: `${completedTasks} / ${tasks.length}` };
  const figures: Figure[] = [
    { icon: "elevators", color: "blue", label: t("col.elevators"), value: String(project.elevators.length) },
    { icon: "today", color: "teal", label: t("project.startDate"), value: formatDate(project.startDate, locale) },
    { icon: "review", color: project.delayed ? "red" : "orange", label: t("col.expectedEnd"), value: formatDate(project.expectedEndDate, locale) },
    lastFigure,
  ];
  // The task that carries each step: the open one, else the last approved.
  const stepTask = (stageId: string) =>
    tasks.find((task) => task.stageId === stageId && task.status !== "completed") ?? tasks.findLast((task) => task.stageId === stageId);
  const pct = tasks.length === 0 ? 0 : Math.round((completedTasks / tasks.length) * 100);
  const stageState = (index: number) => (index < stageIndex || (index === stageIndex && project.status === "completed") ? "done" : index === stageIndex ? "current" : "pending");

  const tabs = [
    { value: "overview", label: t("nav.overview"), href: base },
    { value: "tasks", label: t("nav.tasks"), href: `${base}?tab=tasks`, count: tasks.length },
    { value: "elevators", label: t("nav.elevators"), href: `${base}?tab=elevators`, count: project.elevators.length },
    ...(awaitsReview ? [{ value: "completion", label: t("meta.completion"), href: `${base}?tab=completion` }] : []),
    { value: "documents", label: t("ui.documents"), href: `${base}?tab=documents` },
    ...(seesFinance ? [{ value: "finance", label: t("nav.finance"), href: `${base}?tab=finance` }] : []),
    { value: "milestones", label: t("project.tab.milestones"), href: `${base}?tab=milestones` },
    ...(seesMaterials ? [{ value: "materials", label: t("col.materials"), href: `${base}?tab=materials` }] : []),
    ...(awaitsReview ? [] : [{ value: "completion", label: t("meta.completion"), href: `${base}?tab=completion` }]),
    ...(project.status === "completed" ? [{ value: "handover", label: t("project.tab.handover"), href: `${base}?tab=handover` }] : []),
    { value: "activity", label: t("ui.activity"), href: `${base}?tab=activity` },
  ];

  return (
    <Page
      title={project.name}
      reference={project.reference}
      crumbs={[{ label: t("pages.projects.title"), href: "/admin/projects" }]}
      actions={newTask}
      meta={
        <>
          <StatusBadge status={project.status} />
          {project.status === "completed" ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
          <Text color="secondary">{chief ? `${t("col.chief")}: ${chief.fullName}` : t("project.noChief")}</Text>
          <Text color="secondary">
            {seesCustomers ? <Link href={`/admin/customers/${project.customer.id}`}>{project.customer.name}</Link> : project.customer.name}
          </Text>
        </>
      }>
      {created ? <Banner status="success" title={t("project.created", { reference: project.reference })} /> : null}

      {next ? <NextStep isMine={next.isMine} title={next.title} text={next.text} action={next.action} /> : null}

      {tab === "overview" ? null : (
      <Panel
        title={t("project.stage.title")}
        subtitle={t("project.stage.now", { stage: project.stage.label })}
        isRegion
        actions={stageActions}>
        <Stepper activeStep={stageIndex} label={t("project.stage.label")} density="compact" indicatorPosition="on-track">
          {project.stages.map((stage, index) => (
            <Step key={stage.key} step={index} label={stage.label} />
          ))}
        </Stepper>
      </Panel>

      )}

      <PageTabs label={t("project.tabs")} value={tab} tabs={tabs} />

      {tab === "overview" ? (
        <Grid gap={5} align="start" className={MAIN_AND_SIDE}>
          <VStack gap={5}>
            <Panel title={t("project.overview.title")} actions={<Link href={`${base}?tab=tasks`}>{t("project.openTasks")}</Link>} isRegion>
              <Grid gap={5} align="center" className="sm:grid-cols-[minmax(0,1fr)_auto]">
                <Grid gap={4} className="grid-cols-2">
                  {figures.map((figure) => (
                    <HStack key={figure.label} gap={3} vAlign="center">
                      <IconDisc icon={figure.icon} color={figure.color} size={40} shape="tile" />
                      <VStack gap={0}>
                        <Text type="supporting" color="secondary">
                          {figure.label}
                        </Text>
                        <Text weight="semibold" className="tabular-nums">
                          {figure.value}
                        </Text>
                      </VStack>
                    </HStack>
                  ))}
                </Grid>
                {tasks.length > 0 ? (
                  <DonutBreakdown
                    size="sm"
                    label={t("project.progress")}
                    centerValue={`${pct}%`}
                    centerLabel={t("project.progress")}
                    emptyLabel={t("project.tasks.empty")}
                    slices={[
                      { key: "done", label: t("project.tasksDone"), value: completedTasks, tone: "green" },
                      { key: "left", label: t("project.tasksLeft"), value: tasks.length - completedTasks, tone: "gray" },
                    ]}
                  />
                ) : (
                  <TaskProgress label={t("project.tasksDone")} completed={completedTasks} total={tasks.length} />
                )}
              </Grid>
            </Panel>

            <Panel title={t("project.stage.label")} subtitle={t("project.stage.now", { stage: project.stage.label })} actions={stageActions} flush isRegion>
              <DataTable
                label={t("project.stage.label")}
                columns={[
                  { key: "number", header: t("project.steps.number"), minWidth: 44 },
                  { key: "step", header: t("project.steps.step"), grow: 1.3, minWidth: 150 },
                  { key: "description", header: t("project.steps.description"), grow: 2.4, minWidth: 210 },
                  { key: "date", header: t("project.steps.date"), minWidth: 100 },
                ]}
                rows={project.stages.map((stage, index) => {
                  const state = stageState(index);
                  return {
                    id: stage.id,
                    cells: {
                      number: (
                        <Text weight="semibold" className="tabular-nums">
                          {index + 1}
                        </Text>
                      ),
                      step: (
                        <VStack gap={1} hAlign="start">
                          <Text weight="semibold">{stage.label}</Text>
                          <Token size="sm" color={state === "done" ? "green" : state === "current" ? "blue" : "gray"} label={t(`project.stages.${state}`)} />
                        </VStack>
                      ),
                      description: (
                        <VStack gap={1}>
                          <Text color="secondary">{stage.description ?? t("common.notRecorded")}</Text>
                          {stepTask(stage.id) ? (
                            <HStack gap={2} vAlign="center" wrap="wrap">
                              <Link href={`/admin/tasks/${stepTask(stage.id)!.id}`} className="font-condensed tabular-nums">
                                {stepTask(stage.id)!.reference}
                              </Link>
                              <Text type="supporting" color="secondary">
                                {stepTask(stage.id)!.assigneeName ?? t("project.steps.noChief")}
                              </Text>
                              <StatusBadge status={stepTask(stage.id)!.status} />
                            </HStack>
                          ) : null}
                        </VStack>
                      ),
                      date:
                        state !== "pending" && stage.reachedAt ? (
                          <Text className="tabular-nums">{formatDate(stage.reachedAt, locale)}</Text>
                        ) : (
                          <Text color="secondary">… / … / …</Text>
                        ),
                    },
                  };
                })}
              />
            </Panel>
          </VStack>

          <VStack gap={5}>

            <Panel
              title={t("project.team")}
              isRegion
              flush={project.team.length > 0}
              actions={
                project.canAssign ? (
                  <ActionDialog label={t("project.team.add")} icon="person" size="sm" description={t("project.team.addDesc")}>
                    <TeamForm action={addTeamMemberAction.bind(null, project.id)} people={people} />
                  </ActionDialog>
                ) : null
              }>
              {project.team.length === 0 ? (
                <Text color="secondary">{project.canAssign ? t("project.team.emptyCan") : t("project.team.empty")}</Text>
              ) : (
                <RecordRows
                  compact
                  label={t("project.team")}
                  rows={project.team.map((member) => ({
                    id: member.id,
                    start: <IconDisc icon="person" color={member.role === "chief" ? "blue" : "teal"} size={32} />,
                    title: member.fullName,
                    detail: (
                      <Text type="supporting" color="secondary">
                        {`${role(member.role)} · ${t("project.team.since")} ${formatDate(member.assignedAt, locale)}`}
                      </Text>
                    ),
                    end: project.canAssign ? (
                      <ConfirmAction
                        action={removeTeamMemberAction.bind(null, project.id, member.id)}
                        label={t("ui.remove", { name: member.fullName })}
                        shown={t("common.remove")}
                        description={t("project.team.removeDesc", { name: member.fullName })}
                        confirm={t("project.team.removeConfirm")}
                        variant="ghost"
                        size="sm"
                      />
                    ) : undefined,
                  }))}
                />
              )}
              {project.pastTeam.length > 0 ? (
                <Text type="supporting" color="secondary">
                  {t("project.team.past")}{" "}
                  {project.pastTeam
                    .map((member) => t("project.team.pastLine", { name: member.fullName, role: role(member.role), date: formatDate(member.endedAt, locale) }))
                    .join("; ")}
                </Text>
              ) : null}
            </Panel>

          <Panel
            title={t("ui.documents")}
            isRegion
            actions={<Link href={`${base}?tab=documents`}>{t("project.docs.viewAll")}</Link>}>
            {documents && documents.length > 0 ? (
              <RecordRows
                compact
                label={t("ui.documents")}
                rows={documents.slice(0, RECENT_DOCUMENTS).map((document) => ({
                  id: document.id,
                  start: <IconDisc icon="reports" color={document.isPdf ? "red" : "blue"} size={32} shape="tile" />,
                  title: (
                    <Link href={`/api/files/${document.fileId}`} isExternalLink>
                      {document.title}
                    </Link>
                  ),
                  detail: (
                    <Text type="supporting" color="secondary">
                      {[formatDate(document.at, locale), `${document.sizeKb} KB`].join(" · ")}
                    </Text>
                  ),
                }))}
              />
            ) : (
              <Text color="secondary">{t("project.docs.empty")}</Text>
            )}
          </Panel>

          <Panel title={t("common.details")}>
            <MetadataList>
              <MetadataListItem label={t("col.customer")}>
                {seesCustomers ? <Link href={`/admin/customers/${project.customer.id}`}>{project.customer.name}</Link> : project.customer.name}
              </MetadataListItem>
              <MetadataListItem label={t("col.buildings")}>{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
              <MetadataListItem label={t("col.stage")}>{project.stage.label}</MetadataListItem>
              <MetadataListItem label={t("project.startDate")}>{formatDate(project.startDate, locale)}</MetadataListItem>
              <MetadataListItem label={t("col.expectedEnd")}>{formatDate(project.expectedEndDate, locale)}</MetadataListItem>
              {project.contractValue !== null ? (
                <MetadataListItem label={t("project.contractValue")}>
                  <Text className="tabular-nums">{formatMoney(project.contractValue, project.currency)}</Text>
                </MetadataListItem>
              ) : null}
              <MetadataListItem label={t("col.elevators")}>{project.elevators.length}</MetadataListItem>
              {project.description ? <MetadataListItem label={t("project.description")}>{project.description}</MetadataListItem> : null}
            </MetadataList>
          </Panel>
          </VStack>
        </Grid>
      ) : null}


      {tab === "tasks" ? (
        tasks.length === 0 ? (
          <EmptyState compact title={t("pages.tasks.emptyTitle")} description={canManageTasks ? t("project.tasks.emptyCan") : t("project.tasks.empty")} />
        ) : (
          <Panel title={t("nav.tasks")} flush isRegion>
            <TaskTable label={t("nav.tasks")} tasks={tasks} area="admin" showProject={false} />
          </Panel>
        )
      ) : null}

      {tab === "elevators" ? (
        <Panel
          title={t("nav.elevators")}
          isRegion
          flush={project.elevators.length > 0}
          actions={
            project.canEdit ? (
              <HStack gap={2} wrap="wrap">
                {project.elevators.length > 0 ? (
                  <ActionDialog label={t("project.elevators.status")} size="sm">
                    <ElevatorStatusForm
                      action={setElevatorStatusAction.bind(null, project.id)}
                      elevators={project.elevators.map((elevator) => ({ value: elevator.id, label: elevator.reference }))}
                    />
                  </ActionDialog>
                ) : null}
                <ActionDialog label={t("project.elevators.add")} icon="add" size="sm" container="drawer">
                  <ElevatorForm action={addElevatorAction.bind(null, project.id)} currency={project.currency} />
                </ActionDialog>
                {mayInvoice && project.elevators.length > 0 ? (
                  <Button label={t("project.makeInvoice")} href={`/admin/finance/invoices/new?project=${project.id}`} variant="secondary" size="sm" />
                ) : null}
              </HStack>
            ) : null
          }>
          {project.elevators.length === 0 ? (
            <Text color="secondary">{project.canEdit ? t("project.elevators.emptyCan") : t("project.elevators.empty")}</Text>
          ) : (
            <DataTable
              label={t("project.elevators.label")}
              density="compact"
              columns={[
                { key: "reference", header: t("col.elevator"), minWidth: 150 },
                { key: "type", header: t("project.elevators.type"), minWidth: 160, grow: 2 },
                { key: "serial", header: t("elevator.serial"), minWidth: 140 },
                ...(showPrices ? [{ key: "price", header: t("elevator.price", { currency: project.currency }), minWidth: 150, align: "end" as const }] : []),
                { key: "capacity", header: t("project.elevators.capacity"), minWidth: 140 },
                { key: "status", header: t("col.status"), minWidth: 160 },
              ]}
              rows={project.elevators.map((elevator) => ({
                id: elevator.id,
                cells: {
                  reference: (
                    <Link href={`/admin/elevators/${elevator.id}`} className="font-condensed tabular-nums">
                      {elevator.reference}
                    </Link>
                  ),
                  type: [elevatorTypeLabel(elevator.elevatorType, locale), elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || t("common.notRecorded"),
                  serial: elevator.serialNumber ?? t("common.notRecorded"),
                  price: elevator.unitPrice ? (
                    <Text className="tabular-nums">{formatMoney(elevator.unitPrice, project.currency)}</Text>
                  ) : (
                    <Text color="secondary">{t("elevator.priceNotSet")}</Text>
                  ),
                  capacity:
                    [
                      elevator.capacityKg ? t("elevator.kg", { value: elevator.capacityKg }) : null,
                      elevator.floorsServed ? t("elevator.floors", { value: elevator.floorsServed }) : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || t("common.notRecorded"),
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
      {tab === "finance" && finance ? <ProjectFinancePanel finance={finance} projectId={project.id} mayInvoice={mayInvoice} /> : null}
      {tab === "handover" && handover ? <HandoverPanel projectId={project.id} data={handover} /> : null}

      {tab === "activity" ? (
        <Panel title={t("ui.activity")} subtitle={t("project.activity.hint")} isRegion>
          <ActivityRows label={t("project.activity.label")} lines={activity} />
        </Panel>
      ) : null}

      {tab === "completion" ? (
        <Panel
          title={t("meta.completion")}
          actions={
            <Button
              label={awaitsReview ? t("project.next.reviewAction") : t("project.completion.open")}
              href={`${base}/completion`}
              variant={awaitsReview ? "primary" : "secondary"}
              size="sm"
            />
          }>
          <Text color="secondary">
            {awaitsReview
              ? t("project.completion.waiting")
              : project.status === "completed"
                ? t("project.completion.approved")
                : t("project.completion.how")}
          </Text>
        </Panel>
      ) : null}
    </Page>
  );
}
