import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProjectCompletion } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { getProject } from "@/modules/projects";
import { listProjectTasks } from "@/modules/tasks";
import { AppError } from "@/server/errors";
import { DataTable } from "@/ui/data-table";
import { Button, HStack, MetadataList, MetadataListItem, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskTable } from "@/ui/task-table";

export const metadata: Metadata = { title: "Project" };

// A project as its team sees it: where, what, and the work to do. No money.
export default async function FieldProjectPage({ params }: PageProps<"/field/projects/[id]">) {
  const session = await requireArea("field");
  const { id } = await params;
  const [project, tasks, completion] = await Promise.all([
    getProject(session.ctx, id),
    listProjectTasks(session.ctx, id),
    getProjectCompletion(session.ctx, id),
  ]).catch(
    (error: unknown) => {
      if (error instanceof AppError) notFound();
      throw error;
    },
  );
  const mayStartCompletion = completion.canSubmit && project.status === "active";
  const site = [project.building.address, project.building.city].filter(Boolean).join(", ");

  return (
    <Page title={project.name} crumbs={[{ label: "Today", href: "/field" }]}>
      <HStack gap={3} vAlign="center" wrap="wrap">
        <Text weight="semibold">{project.reference}</Text>
        <StatusBadge status={project.status} />
        {project.delayed ? <StatusBadge status="delayed" /> : null}
      </HStack>

      <Panel title="Site">
        <MetadataList columns={2}>
          <MetadataListItem label="Customer">{project.customer.name}</MetadataListItem>
          <MetadataListItem label="Building">{site ? `${project.building.name}, ${site}` : project.building.name}</MetadataListItem>
          <MetadataListItem label="Stage">{project.stage.label}</MetadataListItem>
          <MetadataListItem label="Expected completion">{formatDate(project.expectedEndDate)}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel
        title="Final completion"
        actions={
          <Button
            label={mayStartCompletion ? "Submit final completion" : "Open final completion"}
            href={`/field/projects/${project.id}/completion`}
            variant={mayStartCompletion && completion.blockers.length === 0 ? "primary" : "secondary"}
            size="sm"
          />
        }>
        <Text color="secondary">
          {project.status === "completed"
            ? "The completion was approved. The report and the photos stay available."
            : project.status === "pending_final_approval"
              ? "The completion report is with an administrator for a decision."
              : mayStartCompletion
                ? (completion.blockers[0] ?? "When the installation is finished, send the completion report with photos.")
                : "The chief of the project submits the completion report with photos."}
        </Text>
      </Panel>

      <Panel title="Tasks">
        {tasks.length === 0 ? (
          <Text color="secondary">No tasks on this project yet.</Text>
        ) : (
          <TaskTable label="Tasks of this project" tasks={tasks} area="field" showProject={false} />
        )}
      </Panel>

      <Panel title="Elevators">
        {project.elevators.length === 0 ? (
          <Text color="secondary">No elevators recorded yet.</Text>
        ) : (
          <DataTable
            label="Elevators of this project"
            density="compact"
            columns={[
              { key: "reference", header: "Elevator", minWidth: 150 },
              { key: "type", header: "Type and make", minWidth: 160, grow: 2 },
              { key: "status", header: "Status", minWidth: 110 },
            ]}
            rows={project.elevators.map((elevator) => ({
              id: elevator.id,
              cells: {
                reference: <Text weight="semibold">{elevator.reference}</Text>,
                type: [elevator.elevatorType, elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || "—",
                status: <StatusBadge status={elevator.status} />,
              },
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
