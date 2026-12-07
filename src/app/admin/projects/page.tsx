import type { Metadata } from "next";
import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/project";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listProjectFilterOptions, listProjects } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, HStack, Link, Section, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { ProjectFilters } from "@/ui/project-filters";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Projects" };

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
  };
  const filtered = Object.values(filter).some(Boolean);
  const [projects, options] = await Promise.all([listProjects(session.ctx, filter), listProjectFilterOptions(session.ctx)]);
  const canCreate = can(session.ctx, "project.create");
  const filters = (
    <Section padding={4} role="region" aria-label={t("common.filters")}>
      <ProjectFilters
        key={JSON.stringify(filter)}
        values={{ q: filter.q, status: filter.status, customer: filter.customerId, person: filter.personId }}
        customers={options.customers.map((customer) => ({ value: customer.id, label: customer.name }))}
        people={options.people.map((person) => ({ value: person.id, label: person.name }))}
      />
    </Section>
  );

  return (
    <Page
      title={t("pages.projects.title")}
      actions={canCreate ? <Button label={t("pages.projects.new")} href="/admin/projects/new" variant="primary" /> : null}>
      {filtered || projects.length > 0 ? filters : null}
      {projects.length === 0 && filtered ? (
        <EmptyState
          title={t("pages.projects.noMatchTitle")}
          description={t("pages.projects.noMatchDesc")}
          actionLabel={t("common.clear")}
          actionHref="/admin/projects"
        />
      ) : projects.length === 0 ? (
        <EmptyState
          title={t("pages.projects.emptyTitle")}
          description={canCreate ? t("pages.projects.emptyDescCreate") : t("pages.projects.emptyDescNone")}
          actionLabel={canCreate ? t("pages.projects.new") : undefined}
          actionHref="/admin/projects/new"
        />
      ) : (
        <TableRegion label={`${t("pages.projects.title")} (${projects.length})`}>
          <DataTable
            label={t("pages.projects.title")}
            columns={[
              { key: "project", header: t("col.project"), grow: 2, minWidth: 200 },
              { key: "customer", header: t("col.customer"), grow: 1.8, minWidth: 180 },
              { key: "stage", header: t("col.stage"), minWidth: 130 },
              { key: "status", header: t("col.status"), minWidth: 160 },
              { key: "due", header: t("col.expectedEnd"), minWidth: 130 },
              { key: "elevators", header: t("col.elevators"), align: "end", minWidth: 100 },
            ]}
            rows={projects.map((project) => ({
              id: project.id,
              cells: {
                project: (
                  <VStack gap={0}>
                    <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>
                    <Text type="supporting" color="secondary" className="font-condensed tabular-nums">
                      {project.reference}
                    </Text>
                  </VStack>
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
                due: formatDate(project.expectedEndDate, locale),
                elevators: project.elevatorCount,
              },
            }))}
          />
        </TableRegion>
      )}
    </Page>
  );
}
