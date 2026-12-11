import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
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

export const generateMetadata = pageTitle("meta.completion");

// The review page (CMP-08): the submissions with their photos, and next to them
// what the reviewer checks them against: the project's tasks and elevators.
export default async function AdminCompletionPage({ params }: PageProps<"/admin/projects/[id]/completion">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const [view, project, tasks] = await orNotFound(
    Promise.all([getProjectCompletion(session.ctx, id), getProject(session.ctx, id), listProjectTasks(session.ctx, id)]),
  );

  return (
    <CompletionView view={view} area="admin">
      <Panel title={t("nav.tasks")} flush={tasks.length > 0} isRegion>
        {tasks.length === 0 ? (
          <Text color="secondary">{t("completion.noTasks")}</Text>
        ) : (
          <TaskTable label={t("completion.tasksLabel")} tasks={tasks} area="admin" showProject={false} />
        )}
      </Panel>
      <Panel title={t("nav.elevators")} flush={project.elevators.length > 0} isRegion>
        {project.elevators.length === 0 ? (
          <Text color="secondary">{t("completion.noElevators")}</Text>
        ) : (
          <DataTable
            label={t("project.elevators.label")}
            density="compact"
            columns={[
              { key: "reference", header: t("col.elevator"), minWidth: 150 },
              { key: "type", header: t("project.elevators.type"), minWidth: 160, grow: 2 },
              { key: "serial", header: t("elevator.serial"), minWidth: 140 },
              { key: "status", header: t("col.status"), minWidth: 170 },
            ]}
            rows={project.elevators.map((elevator) => ({
              id: elevator.id,
              cells: {
                reference: (
                  <Text weight="semibold" className="font-condensed tabular-nums">
                    {elevator.reference}
                  </Text>
                ),
                type: [elevatorTypeLabel(elevator.elevatorType, locale), elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || t("common.notRecorded"),
                serial: elevator.serialNumber ?? t("common.notRecorded"),
                status: <StatusBadge status={elevator.status} />,
              },
            }))}
          />
        )}
      </Panel>
    </CompletionView>
  );
}
