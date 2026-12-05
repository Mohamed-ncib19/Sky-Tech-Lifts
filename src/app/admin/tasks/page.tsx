import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { listTasks } from "@/modules/tasks";
import { Card } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { TaskTable } from "@/ui/task-table";

export const metadata: Metadata = { title: "Tasks" };

export default async function AdminTasksPage() {
  const session = await requireArea("admin");
  const tasks = await listTasks(session.ctx);
  const waiting = tasks.filter((task) => task.status === "pending_approval");
  const blocked = tasks.filter((task) => task.status === "blocked");

  return (
    <Page title="Tasks">
      {tasks.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          description="Tasks are created on a project page, in its Tasks section."
          actionLabel="Open projects"
          actionHref="/admin/projects"
        />
      ) : (
        <>
          {waiting.length > 0 ? (
            <Panel title="Waiting for approval">
              <TaskTable label="Tasks waiting for approval" tasks={waiting} area="admin" />
            </Panel>
          ) : null}
          {blocked.length > 0 ? (
            <Panel title="Blocked">
              <TaskTable label="Blocked tasks" tasks={blocked} area="admin" />
            </Panel>
          ) : null}
          <Card>
            <TaskTable label="All tasks" tasks={tasks} area="admin" />
          </Card>
        </>
      )}
    </Page>
  );
}
