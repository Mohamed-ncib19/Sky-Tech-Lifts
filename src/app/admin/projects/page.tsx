import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/project";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listProjectFilterOptions, listProjects } from "@/modules/projects";
import { summarizeTasksByProject } from "@/modules/tasks";
import { can } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { IconDisc, type DiscColor } from "@/ui/dashboard-widgets";
import { Button, HStack, Link, ProgressBar, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { DrillNote } from "@/ui/drill-note";
import { EmptyState } from "@/ui/kpi";
import { ProjectFilters } from "@/ui/project-filters";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { DueToken } from "@/ui/work-lists";

export const generateMetadata = pageTitle("nav.projects");

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const idOf = (value: string | undefined) => (value && isUuid(value) ? value : undefined);

// The projects the person may see, newest first, narrowed by the search and
// filters in the address (P2-006). A value that makes no sense is ignored.
export default async function ProjectsPage({ searchParams }: PageProps<"/admin/projects">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const status = one(params.status);
  const filter = {
    q: one(params.q)?.trim().slice(0, 100) || undefined,
    status: status && status in PROJECT_STATUSES ? (status as ProjectStatus) : undefined,
    customerId: idOf(one(params.customer)),
    personId: idOf(one(params.person)),
    // From the dashboard: one stage, the open projects only, the late ones only.
    stageId: idOf(one(params.stage)),
    open: one(params.open) === "1" ? true : undefined,
    delayed: one(params.late) === "1" ? true : undefined,
  };
  const filtered = Object.values(filter).some(Boolean);
  const [projects, options, taskSummary] = await Promise.all([listProjects(session.ctx, filter), listProjectFilterOptions(session.ctx), summarizeTasksByProject(session.ctx)]);
  // Each project's tile takes a colour of its own (red when late), as in the page mockup.
  const TILE_COLORS: DiscColor[] = ["blue", "teal", "purple", "orange", "green"];
  const canCreate = can(session.ctx, "project.create");
  const filters = (
    <ProjectFilters
      key={JSON.stringify(filter)}
      values={{ q: filter.q, status: filter.status, customer: filter.customerId, person: filter.personId }}
      customers={options.customers.map((customer) => ({ value: customer.id, label: customer.name }))}
      people={options.people.map((person) => ({ value: person.id, label: person.name }))}
    />
  );

  return (
    <Page
      title={t("pages.projects.title")}
      subtitle={t("pages.projects.subtitle")}
      actions={canCreate ? <Button label={t("pages.projects.new")} href="/admin/projects/new" variant="primary" /> : null}>
      {filter.stageId || filter.open || filter.delayed ? (
        <DrillNote
          title={[
            filter.stageId ? t("drill.stage", { stage: projects[0]?.stageLabel ?? t("drill.thisStage") }) : null,
            filter.open ? t("drill.open") : null,
            filter.delayed ? t("drill.late") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          description={t("drill.fromDashboard")}
          clearLabel={t("drill.showAll")}
          clearHref="/admin/projects"
        />
      ) : null}
      {projects.length === 0 && filtered ? (
        <TableRegion label={t("pages.projects.title")} toolbar={filters} count={0}>
          <EmptyState
            compact
            title={t("pages.projects.noMatchTitle")}
            description={t("pages.projects.noMatchDesc")}
            actionLabel={t("common.clear")}
            actionHref="/admin/projects"
          />
        </TableRegion>
      ) : projects.length === 0 ? (
        <EmptyState
          title={t("pages.projects.emptyTitle")}
          description={canCreate ? t("pages.projects.emptyDescCreate") : t("pages.projects.emptyDescNone")}
          actionLabel={canCreate ? t("pages.projects.new") : undefined}
          actionHref="/admin/projects/new"
        />
      ) : (
        <TableRegion label={t("pages.projects.title")} toolbar={filters} count={projects.length}>
          <DataTable
            label={t("pages.projects.title")}
            columns={[
              { key: "project", header: t("col.project"), grow: 2, minWidth: 190 },
              { key: "customer", header: t("col.customer"), grow: 1.6, minWidth: 140 },
              { key: "stage", header: t("col.stage"), minWidth: 100 },
              { key: "progress", header: t("col.progress"), minWidth: 100 },
              { key: "status", header: t("col.status"), minWidth: 130 },
              { key: "due", header: t("col.expectedEnd"), minWidth: 110 },
              { key: "elevators", header: t("col.elevators"), align: "end", minWidth: 70 },
            ]}
            rows={projects.map((project, i) => {
              const tasks = taskSummary[project.id] ?? { total: 0, completed: 0 };
              const pct = tasks.total > 0 ? Math.round((tasks.completed / tasks.total) * 100) : 0;
              return {
              id: project.id,
              cells: {
                project: (
                  <HStack gap={3} vAlign="center">
                    <IconDisc icon="buildings" color={project.delayed ? "red" : TILE_COLORS[i % TILE_COLORS.length]} size={40} solid shape="tile" />
                    <VStack gap={0}>
                      <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>
                      <Text type="supporting" color="secondary" className="font-condensed tabular-nums">
                        {project.reference}
                      </Text>
                    </VStack>
                  </HStack>
                ),
                progress:
                  tasks.total > 0 ? (
                    <VStack gap={1}>
                      <Text type="supporting" weight="semibold" className="tabular-nums">{`${pct}%`}</Text>
                      <ProgressBar
                        label={t("task.doneOf", { completed: tasks.completed, total: tasks.total })}
                        isLabelHidden
                        value={tasks.completed}
                        max={tasks.total}
                        variant={project.delayed ? "error" : pct === 100 ? "success" : "accent"}
                      />
                    </VStack>
                  ) : (
                    <Text type="supporting" color="secondary">
                      {t("task.noTasks")}
                    </Text>
                  ),
                customer: (
                  <VStack gap={0}>
                    <Text>{project.customerName}</Text>
                    <Text type="supporting" color="secondary">
                      {project.buildingName}
                    </Text>
                  </VStack>
                ),
                stage: project.stageLabel,
                status: (
                  <HStack gap={1} wrap="wrap">
                    <StatusBadge status={project.status} />
                    {project.delayed ? <StatusBadge status="delayed" /> : null}
                  </HStack>
                ),
                due: project.status === "completed" || project.status === "cancelled" ? formatDate(project.expectedEndDate, locale) : <DueToken date={project.expectedEndDate} overdue={project.delayed} />,
                elevators: project.elevatorCount,
              },
              };
            })}
          />
        </TableRegion>
      )}
    </Page>
  );
}
