import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/project";
import { listProjectFilterOptions, listProjects } from "@/modules/projects";
import { isUuid } from "@/server/validation";
import { DataTable } from "@/ui/data-table";
import { Button, Card, HStack, Link, Text, VStack } from "@/ui/ds";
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
  const session = await requireArea("admin");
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
    <Card role="region" aria-label="Search and filters">
      <ProjectFilters
        key={JSON.stringify(filter)}
        values={{ q: filter.q, status: filter.status, customer: filter.customerId, person: filter.personId }}
        customers={options.customers.map((customer) => ({ value: customer.id, label: customer.name }))}
        people={options.people.map((person) => ({ value: person.id, label: person.name }))}
      />
    </Card>
  );

  return (
    <Page
      title="Projects"
      actions={canCreate ? <Button label="New project" href="/admin/projects/new" variant="primary" /> : null}>
      {filtered || projects.length > 0 ? filters : null}
      {projects.length === 0 && filtered ? (
        <EmptyState title="No project matches" description="Change the search or the filters, or clear them to see every project." actionLabel="Clear" actionHref="/admin/projects" />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description={
            canCreate
              ? "Create the first project. Its customer, building and elevators can be added in the same step."
              : "No project is visible to you."
          }
          actionLabel={canCreate ? "New project" : undefined}
          actionHref="/admin/projects/new"
        />
      ) : (
        <Card role="region" aria-label={filtered ? `Projects found (${projects.length})` : "Projects"}>
          <DataTable
            label="Projects"
            columns={[
              { key: "project", header: "Project" },
              { key: "customer", header: "Customer" },
              { key: "stage", header: "Stage" },
              { key: "status", header: "Status" },
              { key: "due", header: "Expected completion" },
              { key: "elevators", header: "Elevators", align: "end" },
            ]}
            rows={projects.map((project) => ({
              id: project.id,
              cells: {
                project: (
                  <VStack gap={0}>
                    <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>
                    <Text type="supporting" color="secondary">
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
                due: formatDate(project.expectedEndDate),
                elevators: project.elevatorCount,
              },
            }))}
          />
        </Card>
      )}
    </Page>
  );
}
