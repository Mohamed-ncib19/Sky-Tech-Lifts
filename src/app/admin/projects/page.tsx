import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { listProjects } from "@/server/services/projects";
import { DataTable } from "@/ui/data-table";
import { Button, Card, HStack, Link, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const session = await requireArea("admin");
  const projects = await listProjects(session.ctx);
  const canCreate = can(session.ctx, "project.create");

  return (
    <Page
      title="Projects"
      actions={canCreate ? <Button label="New project" href="/admin/projects/new" variant="primary" /> : null}>
      {projects.length === 0 ? (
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
        <Card>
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
