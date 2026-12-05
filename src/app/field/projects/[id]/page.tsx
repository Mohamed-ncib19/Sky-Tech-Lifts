import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProjectCompletion } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { getProject } from "@/modules/projects";
import { listProjectTasks } from "@/modules/tasks";
import { AppError } from "@/server/errors";
import { Banner, Button, HStack, MetadataList, MetadataListItem, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskProgress } from "@/ui/task-progress";
import { DueToken, RecordRows, TaskRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Project" };

// A project as its team sees it: what it needs next, the work to do, the site. No money.
export default async function FieldProjectPage({ params }: PageProps<"/field/projects/[id]">) {
  const session = await requireArea("field");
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
    <Page title={project.name} crumbs={[{ label: "Projects", href: "/field/projects" }]}>
      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Project status">
        <Text weight="semibold">{project.reference}</Text>
        <StatusBadge status={project.status} />
        {project.status === "completed" ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
      </HStack>
      <TaskProgress label="Tasks completed" completed={completed.length} total={tasks.length} />

      {project.status === "completed" ? (
        <Banner
          status="success"
          title="The completion was approved"
          description="The report and the photos stay available."
          endContent={<Button label="Open final completion" href={completionHref} variant="secondary" size="sm" />}
        />
      ) : project.status === "pending_final_approval" ? (
        <Banner
          status="info"
          title="The completion report is with an administrator"
          description="You are told as soon as a decision is taken."
          endContent={<Button label="Open final completion" href={completionHref} variant="secondary" size="sm" />}
        />
      ) : mayStartCompletion ? (
        <Banner
          status={wasReturned ? "warning" : "info"}
          title={wasReturned ? "The final completion was returned to you" : readyToSubmit ? "Ready for final completion" : "Final completion"}
          description={
            wasReturned
              ? (lastReview?.reason ?? undefined)
              : (completion.blockers[0] ?? "When the installation is finished, send the completion report with photos.")
          }
          endContent={
            <Button
              label={readyToSubmit || wasReturned ? "Submit final completion" : "Open final completion"}
              href={completionHref}
              variant={readyToSubmit ? "primary" : "secondary"}
              size="sm"
            />
          }
        />
      ) : null}

      <Panel title={`Tasks to do (${open.length})`} isRegion regionLabel="Tasks">
        {open.length === 0 ? (
          <Text color="secondary">{tasks.length === 0 ? "No tasks on this project yet." : "Every task of this project is completed."}</Text>
        ) : (
          <TaskRows label="Tasks of this project" tasks={open} area="field" showProject={false} showAssignee />
        )}
      </Panel>

      {completed.length > 0 ? (
        <Panel title={`Completed (${completed.length})`} isRegion regionLabel="Completed tasks">
          <TaskRows label="Completed tasks of this project" tasks={completed} area="field" showProject={false} showAssignee />
        </Panel>
      ) : null}

      <Panel title="Site">
        <MetadataList>
          <MetadataListItem label="Customer">{project.customer.name}</MetadataListItem>
          <MetadataListItem label="Building">{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
          <MetadataListItem label="Stage">{project.stage.label}</MetadataListItem>
          <MetadataListItem label="Expected completion">{formatDate(project.expectedEndDate)}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel title="Elevators" isRegion>
        {project.elevators.length === 0 ? (
          <Text color="secondary">No elevators recorded yet.</Text>
        ) : (
          <RecordRows
            label="Elevators of this project"
            rows={project.elevators.map((elevator) => ({
              id: elevator.id,
              title: elevator.reference,
              detail: [elevator.elevatorType, elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || undefined,
              end: <StatusBadge status={elevator.status} />,
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
