import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { notFound } from "next/navigation";
import { getProjectCompletion } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { getProject } from "@/modules/projects";
import { listProjectTasks } from "@/modules/tasks";
import { AppError } from "@/server/errors";
import { Banner, Button, MetadataList, MetadataListItem, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskProgress } from "@/ui/task-progress";
import { DueToken, RecordRows, TaskRows } from "@/ui/work-lists";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.project");

// A project as its team sees it: what it needs next, the work to do, the site. No money.
export default async function FieldProjectPage({ params }: PageProps<"/field/projects/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("field"), getTranslator()]);
  const { id } = await params;
  const [project, tasks, completion] = await Promise.all([
    getProject(session.ctx, id),
    listProjectTasks(session.ctx, id),
    getProjectCompletion(session.ctx, id),
  ]).catch((error: unknown) => {
    if (error instanceof AppError) notFound();
    throw error;
  });
  const mayStartCompletion = completion.canSubmit && project.status === "active";
  const readyToSubmit = mayStartCompletion && completion.blockers.length === 0;
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");
  const completionHref = `/field/projects/${project.id}/completion`;
  const open = tasks.filter((task) => task.status !== "completed");
  const completed = tasks.filter((task) => task.status === "completed");
  const lastReview = completion.submissions[0]?.review;
  const wasReturned = project.status === "active" && lastReview && lastReview.decision !== "approved";

  return (
    <Page
      title={project.name}
      crumbs={[{ label: t("nav.projects"), href: "/field/projects" }]}
      meta={
        <>
          <StatusBadge status={project.status} />
          {project.status === "completed" ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
          <Text color="secondary" className="font-condensed tabular-nums">
            {project.reference}
          </Text>
        </>
      }>
      <TaskProgress label={t("project.tasksDone")} completed={completed.length} total={tasks.length} />

      {project.status === "completed" ? (
        <Banner
          status="success"
          title={t("fp.approvedTitle")}
          description={t("fp.approvedDesc")}
          endContent={<Button label={t("fp.open")} href={completionHref} variant="secondary" size="sm" />}
        />
      ) : project.status === "pending_final_approval" ? (
        <Banner
          status="info"
          title={t("fp.pendingTitle")}
          description={t("fp.pendingDesc")}
          endContent={<Button label={t("fp.open")} href={completionHref} variant="secondary" size="sm" />}
        />
      ) : mayStartCompletion ? (
        <Banner
          status={wasReturned ? "warning" : "info"}
          title={wasReturned ? t("fp.returned") : readyToSubmit ? t("fp.ready") : t("cv.title")}
          description={
            wasReturned
              ? (lastReview?.reason ?? undefined)
              : (completion.blockers[0] ?? t("fp.whenFinished"))
          }
          endContent={
            <Button
              label={readyToSubmit || wasReturned ? t("cmp.submit") : t("fp.open")}
              href={completionHref}
              variant={readyToSubmit ? "primary" : "secondary"}
              size="sm"
            />
          }
        />
      ) : null}

      {/* What is installed comes before the work: each elevator's type decides how. */}
      <Panel title={t("fp.toInstall")} subtitle={t("fp.toInstallHint")} isRegion regionLabel={t("nav.elevators")}>
        {project.elevators.length === 0 ? (
          <Text color="secondary">{t("fp.noElevators")}</Text>
        ) : (
          <RecordRows
            label={t("fp.elevatorsLabel")}
            rows={project.elevators.map((elevator) => ({
              id: elevator.id,
              title: elevatorTypeLabel(elevator.elevatorType, locale) ?? t("elevator.typeNotSet"),
              detail: (
                <Text type="supporting" color="secondary">
                  {[
                    elevator.reference,
                    elevator.serialNumber ? t("fp.serial", { serial: elevator.serialNumber }) : t("fp.serialMissing"),
                    [elevator.manufacturer, elevator.model].filter(Boolean).join(" "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ),
              end: <StatusBadge status={elevator.status} />,
            }))}
          />
        )}
      </Panel>

      <Panel title={t("fp.toDo", { count: open.length })} isRegion regionLabel={t("nav.tasks")}>
        {open.length === 0 ? (
          <Text color="secondary">{tasks.length === 0 ? t("fp.noTasks") : t("fp.allDone")}</Text>
        ) : (
          <TaskRows label={t("fp.tasksLabel")} tasks={open} area="field" showProject={false} showAssignee />
        )}
      </Panel>

      {completed.length > 0 ? (
        <Panel title={t("fp.completed", { count: completed.length })} isRegion regionLabel={t("fp.completedLabel")}>
          <TaskRows label={t("fp.completedLabel")} tasks={completed} area="field" showProject={false} showAssignee />
        </Panel>
      ) : null}

      <Panel title={t("fp.site")} isRegion>
        <MetadataList>
          <MetadataListItem label={t("col.customer")}>{project.customer.name}</MetadataListItem>
          <MetadataListItem label={t("rec.building")}>{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
          <MetadataListItem label={t("stage.stage")}>{project.stage.label}</MetadataListItem>
          <MetadataListItem label={t("rec.expectedEnd")}>{formatDate(project.expectedEndDate, locale)}</MetadataListItem>
        </MetadataList>
      </Panel>

    </Page>
  );
}
