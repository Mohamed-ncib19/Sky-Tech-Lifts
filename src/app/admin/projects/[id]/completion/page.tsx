import type { Metadata } from "next";
import { getProjectCompletion } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { getProject } from "@/modules/projects";
import { listProjectTasks } from "@/modules/tasks";
import { CompletionView } from "@/ui/completion-view";
import { DataTable } from "@/ui/data-table";
import { Text } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { StatusBadge } from "@/ui/status-badge";
import { TaskTable } from "@/ui/task-table";
import { orNotFound } from "../../../form-helpers";

export const metadata: Metadata = { title: "Final completion" };

// The review page (CMP-08): the submissions with their photos, and next to them
// what the reviewer checks them against: the project's tasks and elevators.
export default async function AdminCompletionPage({ params }: PageProps<"/admin/projects/[id]/completion">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const [view, project, tasks] = await orNotFound(
    Promise.all([getProjectCompletion(session.ctx, id), getProject(session.ctx, id), listProjectTasks(session.ctx, id)]),
  );

  return (
    <CompletionView view={view} area="admin">
      <Panel title="Tasks">
        {tasks.length === 0 ? (
          <Text color="secondary">No tasks were recorded on this project.</Text>
        ) : (
          <TaskTable label="Tasks of this project" tasks={tasks} area="admin" showProject={false} />
        )}
      </Panel>
      <Panel title="Elevators">
        {project.elevators.length === 0 ? (
          <Text color="secondary">No elevators are recorded on this project.</Text>
        ) : (
          <DataTable
            label="Elevators of this project"
            density="compact"
            columns={[
              { key: "reference", header: "Elevator", minWidth: 150 },
              { key: "type", header: "Type and make", minWidth: 160, grow: 2 },
              { key: "serial", header: "Serial number", minWidth: 140 },
              { key: "status", header: "Status", minWidth: 170 },
            ]}
            rows={project.elevators.map((elevator) => ({
              id: elevator.id,
              cells: {
                reference: <Text weight="semibold">{elevator.reference}</Text>,
                type: [elevator.elevatorType, elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || "—",
                serial: elevator.serialNumber ?? "—",
                status: <StatusBadge status={elevator.status} />,
              },
            }))}
          />
        )}
      </Panel>
    </CompletionView>
  );
}
