import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { listProjects } from "@/modules/projects";
import { listMyTasks } from "@/modules/tasks";
import { DataTable } from "@/ui/data-table";
import { Grid, Link, Text, VStack } from "@/ui/ds";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskTable } from "@/ui/task-table";

export const metadata: Metadata = { title: "Today" };

// The personal dashboard (CHF-11..13): only the caller's own work, today's first.
export default async function FieldHomePage() {
  const session = await requireArea("field");
  const [tasks, projects] = await Promise.all([listMyTasks(session.ctx), listProjects(session.ctx)]);
  const open = tasks.filter((task) => task.status !== "completed");
  const count = (...statuses: string[]) => tasks.filter((task) => statuses.includes(task.status)).length;

  return (
    <Page title={`Hello, ${session.user.fullName}`}>
      {tasks.length === 0 && projects.length === 0 ? (
        <EmptyState
          title="No work is assigned to you yet"
          description="Projects, tasks and maintenance visits appear here as soon as an administrator assigns them."
        />
      ) : (
        <>
          <Grid columns={{ minWidth: 150, max: 4, repeat: "fit" }} gap={4}>
            <KpiCard label="To start" value={count("assigned")} />
            <KpiCard label="In progress" value={count("in_progress", "blocked", "rejected")} />
            <KpiCard label="Waiting for approval" value={count("pending_approval")} />
            <KpiCard label="Overdue" value={open.filter((task) => task.overdue).length} />
          </Grid>

          <Panel title="My tasks">
            {open.length === 0 ? (
              <Text color="secondary">No open task. Completed tasks stay on their project.</Text>
            ) : (
              <TaskTable label="My tasks" tasks={open} area="field" showAssignee={false} />
            )}
          </Panel>

          <Panel title="My projects">
            {projects.length === 0 ? (
              <Text color="secondary">You are not on a project team yet.</Text>
            ) : (
              <DataTable
                label="My projects"
                columns={[
                  { key: "project", header: "Project", minWidth: 200, grow: 2 },
                  { key: "site", header: "Customer and site", minWidth: 180 },
                  { key: "stage", header: "Stage", minWidth: 150 },
                  { key: "status", header: "Status", minWidth: 110 },
                ]}
                rows={projects.map((project) => ({
                  id: project.id,
                  cells: {
                    project: (
                      <VStack gap={0}>
                        <Link href={`/field/projects/${project.id}`}>{project.name}</Link>
                        <Text type="supporting" color="secondary">
                          {project.reference}
                        </Text>
                      </VStack>
                    ),
                    site: `${project.customerName}, ${project.buildingName}`,
                    stage: project.stageLabel,
                    status: <StatusBadge status={project.delayed ? "delayed" : project.status} />,
                  },
                }))}
              />
            )}
          </Panel>
        </>
      )}
    </Page>
  );
}
