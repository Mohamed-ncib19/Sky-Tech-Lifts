import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { listRecentActivity } from "@/modules/activity";
import { getAdminDashboard, getAttention } from "@/modules/dashboard";
import { listProjects } from "@/modules/projects";
import { summarizeTasksByProject } from "@/modules/tasks";
import { ActivityRows } from "@/ui/activity-rows";
import { DataTable } from "@/ui/data-table";
import { Button, Grid, Link, Text, VStack } from "@/ui/ds";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskProgress } from "@/ui/task-progress";
import { AttentionList, DueToken } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Dashboard" };

const OPEN = ["draft", "active", "on_hold", "pending_final_approval"];

// The administration home answers one question first: what is waiting for me?
// Then the state of the company in four figures, then the projects under way.
export default async function AdminHomePage() {
  const session = await requireArea("admin");
  const [{ projects, elevators, employees }, attention, activity] = await Promise.all([
    getAdminDashboard(session.ctx),
    getAttention(session.ctx),
    listRecentActivity(session.ctx, 8),
  ]);
  const seesProjects = projects !== null;
  const noTasks: Awaited<ReturnType<typeof summarizeTasksByProject>> = {};
  const [allProjects, taskSummary] = seesProjects
    ? await Promise.all([listProjects(session.ctx), summarizeTasksByProject(session.ctx)])
    : [[], noTasks];
  const openProjects = allProjects.filter((project) => OPEN.includes(project.status));
  const canCreate = can(session.ctx, "project.create");

  if (!projects && !employees && attention.length === 0) {
    return (
      <Page title="Dashboard">
        <EmptyState
          title="Nothing needs your attention right now"
          description="The figures for your role appear here once their module is available."
        />
      </Page>
    );
  }

  return (
    <Page
      title="Dashboard"
      actions={canCreate ? <Button label="New project" href="/admin/projects/new" variant="primary" /> : null}>
      <Panel title={attention.length > 0 ? `Needs you (${attention.length})` : "Needs you"} isRegion regionLabel="Needs you">
        {attention.length === 0 ? (
          <Text color="secondary">Nothing is waiting for you. New approvals and problems appear here by themselves.</Text>
        ) : (
          <AttentionList items={attention} />
        )}
      </Panel>

      {projects && elevators ? (
        <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
          <KpiCard
            label="Active projects"
            value={projects.active}
            note={projects.delayed > 0 ? `${projects.delayed} delayed` : "None delayed"}
          />
          <KpiCard label="Completed projects" value={projects.completed} />
          <KpiCard label="Elevators" value={elevators.total} note={`${elevators.installing} being installed`} />
          {employees ? (
            <KpiCard
              label="People"
              value={employees.active}
              note={employees.invited > 0 ? `${employees.invited} invited, not yet joined` : "Active accounts"}
            />
          ) : null}
        </Grid>
      ) : null}

      {seesProjects ? (
        <Panel title="Projects under way" actions={<Link href="/admin/projects">All projects</Link>}>
          {openProjects.length === 0 ? (
            <EmptyState
              compact
              title="No project under way"
              description="Create a project. You can add its customer and building in the same step."
              actionLabel={canCreate ? "New project" : undefined}
              actionHref="/admin/projects/new"
            />
          ) : (
            <DataTable
              label="Projects under way"
              columns={[
                { key: "project", header: "Project", minWidth: 220, grow: 2 },
                { key: "chief", header: "Chief", minWidth: 130 },
                { key: "progress", header: "Tasks", minWidth: 170, grow: 1.5 },
                { key: "state", header: "Status", minWidth: 165, grow: 1.2 },
                { key: "due", header: "Due", minWidth: 130 },
              ]}
              rows={openProjects.map((project) => {
                const tasks = taskSummary[project.id] ?? { total: 0, completed: 0 };
                return {
                  id: project.id,
                  cells: {
                    project: (
                      <VStack gap={0}>
                        <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>
                        <Text type="supporting" color="secondary">
                          {project.customerName}
                        </Text>
                      </VStack>
                    ),
                    chief: project.chiefName ?? <Text color="secondary">Nobody yet</Text>,
                    progress: <TaskProgress label={`Tasks of ${project.name}`} completed={tasks.completed} total={tasks.total} />,
                    state: <StatusBadge status={project.status} />,
                    due: <DueToken date={project.expectedEndDate} overdue={project.delayed} />,
                  },
                };
              })}
            />
          )}
        </Panel>
      ) : null}

      {activity.length > 0 ? (
        <Panel title="Recent activity" isRegion>
          <ActivityRows label="Recent activity" lines={activity} showProject />
        </Panel>
      ) : null}
    </Page>
  );
}
