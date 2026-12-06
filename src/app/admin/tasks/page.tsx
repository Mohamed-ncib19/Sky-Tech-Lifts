import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { TASK_VIEWS, getTaskStatistics, listTaskFilterOptions, listTasks, type TaskView } from "@/modules/tasks";
import { isUuid } from "@/server/validation";
import { DataTable } from "@/ui/data-table";
import { Card, Link, Text } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { TaskFilters } from "@/ui/task-filters";
import { TaskProgress } from "@/ui/task-progress";
import { TaskTable } from "@/ui/task-table";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Tasks" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const uuid = (value: string | undefined) => (value && isUuid(value) ? value : undefined);

type Figures = Awaited<ReturnType<typeof getTaskStatistics>>["byProject"][number] | Awaited<ReturnType<typeof getTaskStatistics>>["byPerson"][number];

const FIGURE_COLUMNS = [
  { key: "all", header: "All", align: "end", minWidth: 70 },
  { key: "completed", header: "Completed", align: "end", minWidth: 110 },
  { key: "open", header: "Open", align: "end", minWidth: 80 },
  { key: "overdue", header: "Overdue", align: "end", minWidth: 90 },
  { key: "progress", header: "Progress", minWidth: 170, grow: 1.5 },
] as const;

// The figures of one line; a count above zero links to the tasks it counts.
function figureCells(row: Figures, label: string, filter: string) {
  const counted = (count: number, view?: TaskView) =>
    count > 0 ? <Link href={`/admin/tasks?${view ? `view=${view}&` : ""}${filter}`}>{count}</Link> : <Text color="secondary">0</Text>;
  return {
    all: counted(row.total),
    completed: counted(row.completed, "completed"),
    open: counted(row.open, "open"),
    overdue: counted(row.overdue, "overdue"),
    progress: <TaskProgress label={`Tasks of ${label}`} completed={row.completed} total={row.total} />,
  };
}

// Every task the person may see (TSK-11), narrowed by the filters in the
// address (TSK-12), and the figures per project and per person (TSK-13).
// A filter value that makes no sense is ignored.
export default async function AdminTasksPage({ searchParams }: PageProps<"/admin/tasks">) {
  const session = await requireArea("admin");
  const params = await searchParams;
  const tab = one(params.tab) === "figures" ? "figures" : "list";
  const tabs = (
    <PageTabs
      label="Parts of tasks"
      value={tab}
      tabs={[
        { value: "list", label: "List", href: "/admin/tasks" },
        { value: "figures", label: "Figures", href: "/admin/tasks?tab=figures" },
      ]}
    />
  );

  if (tab === "figures") {
    const { byProject, byPerson } = await getTaskStatistics(session.ctx);
    return (
      <Page title="Tasks">
        {tabs}
        {byProject.length === 0 ? (
          <EmptyState title="No tasks yet" description="The figures appear once a project has tasks." actionLabel="Open projects" actionHref="/admin/projects" />
        ) : (
          <>
            <Panel title="By project" isRegion>
              <DataTable
                label="Task figures by project"
                columns={[{ key: "name", header: "Project", minWidth: 200, grow: 2 }, ...FIGURE_COLUMNS]}
                rows={byProject.map((row) => ({
                  id: row.id,
                  cells: { name: <Link href={`/admin/projects/${row.id}?tab=tasks`}>{row.name}</Link>, ...figureCells(row, row.name, `project=${row.id}`) },
                }))}
              />
            </Panel>
            <Panel title="By person" isRegion>
              <DataTable
                label="Task figures by person"
                columns={[{ key: "name", header: "Assigned to", minWidth: 200, grow: 2 }, ...FIGURE_COLUMNS]}
                rows={byPerson.map((row) => ({
                  id: row.id ?? "nobody",
                  cells: row.id
                    ? { name: <Text>{row.name}</Text>, ...figureCells(row, row.name ?? "this person", `person=${row.id}`) }
                    : {
                        name: <Text color="secondary">Nobody yet</Text>,
                        all: row.total,
                        completed: row.completed,
                        open: row.open,
                        overdue: row.overdue,
                        progress: <TaskProgress label="Tasks nobody holds" completed={row.completed} total={row.total} />,
                      },
                }))}
              />
            </Panel>
          </>
        )}
      </Page>
    );
  }

  const view = one(params.view);
  const filter = {
    view: TASK_VIEWS.includes(view as TaskView) ? (view as TaskView) : undefined,
    projectId: uuid(one(params.project)),
    assigneeId: uuid(one(params.person)),
  };
  const filtered = Object.values(filter).some(Boolean);
  const [tasks, options] = await orNotFound(Promise.all([listTasks(session.ctx, filter), listTaskFilterOptions(session.ctx)]));

  return (
    <Page title="Tasks">
      {tabs}
      {filtered || tasks.length > 0 ? (
        <Card role="region" aria-label="Filters">
          <TaskFilters
            key={JSON.stringify(filter)}
            values={{ view: filter.view, project: filter.projectId, person: filter.assigneeId }}
            projects={options.projects.map((project) => ({ value: project.id, label: project.name }))}
            people={options.people.map((person) => ({ value: person.id, label: person.name }))}
          />
        </Card>
      ) : null}
      {tasks.length === 0 ? (
        filtered ? (
          <EmptyState title="No task matches" description="Change the filters, or clear them to see every task." actionLabel="Clear" actionHref="/admin/tasks" />
        ) : (
          <EmptyState
            title="No tasks yet"
            description="Tasks are created on a project page, in its Tasks section."
            actionLabel="Open projects"
            actionHref="/admin/projects"
          />
        )
      ) : (
        <Card role="region" aria-label={filtered ? `Tasks found (${tasks.length})` : `Tasks (${tasks.length})`}>
          <TaskTable label="Tasks" tasks={tasks} area="admin" />
        </Card>
      )}
    </Page>
  );
}
