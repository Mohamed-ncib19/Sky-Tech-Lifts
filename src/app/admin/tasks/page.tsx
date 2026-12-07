import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { TASK_VIEWS, getTaskStatistics, listTaskFilterOptions, listTasks, type TaskView } from "@/modules/tasks";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Link, Section, Text } from "@/ui/ds";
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

// The figures of one line; a count above zero links to the tasks it counts.
function figureCells(row: Figures, label: string, filter: string) {
  const counted = (count: number, view?: TaskView) =>
    count > 0 ? <Link href={`/admin/tasks?${view ? `view=${view}&` : ""}${filter}`}>{count}</Link> : <Text color="secondary">0</Text>;
  return {
    all: counted(row.total),
    completed: counted(row.completed, "completed"),
    open: counted(row.open, "open"),
    overdue: counted(row.overdue, "overdue"),
    progress: <TaskProgress label={`${label}`} completed={row.completed} total={row.total} />,
  };
}

// Every task the person may see (TSK-11), narrowed by the filters in the
// address (TSK-12), and the figures per project and per person (TSK-13).
export default async function AdminTasksPage({ searchParams }: PageProps<"/admin/tasks">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const tab = one(params.tab) === "figures" ? "figures" : "list";
  const tabs = (
    <PageTabs
      label={t("pages.tasks.title")}
      value={tab}
      tabs={[
        { value: "list", label: t("pages.tasks.tabList"), href: "/admin/tasks" },
        { value: "figures", label: t("pages.tasks.tabFigures"), href: "/admin/tasks?tab=figures" },
      ]}
    />
  );

  const figureColumns = [
    { key: "all", header: t("common.all"), align: "end" as const, minWidth: 70 },
    { key: "completed", header: t("filter.completed"), align: "end" as const, minWidth: 110 },
    { key: "open", header: t("filter.open"), align: "end" as const, minWidth: 80 },
    { key: "overdue", header: t("filter.overdue"), align: "end" as const, minWidth: 90 },
    { key: "progress", header: locale === "fr" ? "Avancement" : "Progress", minWidth: 170, grow: 1.5 },
  ];

  if (tab === "figures") {
    const { byProject, byPerson } = await getTaskStatistics(session.ctx);
    return (
      <Page title={t("pages.tasks.title")}>
        {tabs}
        {byProject.length === 0 ? (
          <EmptyState
            title={t("pages.tasks.emptyTitle")}
            description={t("pages.tasks.emptyDesc")}
            actionLabel={t("pages.tasks.openProjects")}
            actionHref="/admin/projects"
          />
        ) : (
          <>
            <Panel title={t("pages.tasks.byProject")} isRegion>
              <DataTable
                label={t("pages.tasks.byProject")}
                columns={[{ key: "name", header: t("col.project"), minWidth: 200, grow: 2 }, ...figureColumns]}
                rows={byProject.map((row) => ({
                  id: row.id,
                  cells: { name: <Link href={`/admin/projects/${row.id}?tab=tasks`}>{row.name}</Link>, ...figureCells(row, row.name, `project=${row.id}`) },
                }))}
              />
            </Panel>
            <Panel title={t("pages.tasks.byPerson")} isRegion>
              <DataTable
                label={t("pages.tasks.byPerson")}
                columns={[{ key: "name", header: locale === "fr" ? "Intervenant" : "Assigned to", minWidth: 200, grow: 2 }, ...figureColumns]}
                rows={byPerson.map((row) => ({
                  id: row.id ?? "nobody",
                  cells: row.id
                    ? { name: <Text>{row.name}</Text>, ...figureCells(row, row.name ?? "person", `person=${row.id}`) }
                    : {
                        name: <Text color="secondary">{t("common.unassigned")}</Text>,
                        all: row.total,
                        completed: row.completed,
                        open: row.open,
                        overdue: row.overdue,
                        progress: <TaskProgress label={t("common.unassigned")} completed={row.completed} total={row.total} />,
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
    <Page title={t("pages.tasks.title")}>
      {tabs}
      {filtered || tasks.length > 0 ? (
        <Section padding={4} role="region" aria-label={t("common.filters")}>
          <TaskFilters
            key={JSON.stringify(filter)}
            values={{ view: filter.view, project: filter.projectId, person: filter.assigneeId }}
            projects={options.projects.map((project) => ({ value: project.id, label: project.name }))}
            people={options.people.map((person) => ({ value: person.id, label: person.name }))}
          />
        </Section>
      ) : null}
      {tasks.length === 0 ? (
        filtered ? (
          <EmptyState
            title={t("pages.tasks.noMatchTitle")}
            description={t("pages.tasks.noMatchDesc")}
            actionLabel={t("common.clear")}
            actionHref="/admin/tasks"
          />
        ) : (
          <EmptyState
            title={t("pages.tasks.emptyTitle")}
            description={t("pages.tasks.emptyDesc")}
            actionLabel={t("pages.tasks.openProjects")}
            actionHref="/admin/projects"
          />
        )
      ) : (
        <TableRegion label={`${t("pages.tasks.title")} (${tasks.length})`}>
          <TaskTable label={t("pages.tasks.title")} tasks={tasks} area="admin" />
        </TableRegion>
      )}
    </Page>
  );
}
