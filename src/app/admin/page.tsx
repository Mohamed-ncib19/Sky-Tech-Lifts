import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getAdminDashboard } from "@/server/services/dashboard";
import { DataTable, type DataRow } from "@/ui/data-table";
import { Grid, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Dashboard" };

type ProjectRow = {
  id: string;
  reference: string;
  name: string;
  status: string;
  expectedEndDate: Date | null;
  customer: { name: string };
};

function projectRows(projects: ProjectRow[], late: boolean): DataRow[] {
  return projects.map((project) => ({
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
      customer: project.customer.name,
      state: late ? `Due ${formatDate(project.expectedEndDate)}` : <StatusBadge status={project.status} />,
    },
  }));
}

export default async function AdminHomePage() {
  const session = await requireArea("admin");
  const { projects, elevators, recentProjects, delayedProjects, employees } = await getAdminDashboard(session.ctx);
  const canCreate = can(session.ctx, "project.create");

  if (!projects && !employees) {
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
    <Page title="Dashboard">
      {projects && elevators ? (
        <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
          <KpiCard
            label="Active projects"
            value={projects.active}
            note={projects.delayed > 0 ? `${projects.delayed} delayed` : "None delayed"}
          />
          <KpiCard label="Completed projects" value={projects.completed} />
          <KpiCard label="Elevators" value={elevators.total} />
          <KpiCard label="Installations in progress" value={elevators.installing} />
        </Grid>
      ) : null}

      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
        {recentProjects ? (
          <Panel title="Recent projects" actions={<Link href="/admin/projects">All projects</Link>}>
            {recentProjects.length === 0 ? (
              <EmptyState
                compact
                title="No projects yet"
                description="Create the first project. You can add its customer and building in the same step."
                actionLabel={canCreate ? "New project" : undefined}
                actionHref="/admin/projects/new"
              />
            ) : (
              <DataTable
                label="Recent projects"
                density="compact"
                columns={[
                  { key: "project", header: "Project" },
                  { key: "customer", header: "Customer" },
                  { key: "state", header: "Status" },
                ]}
                rows={projectRows(recentProjects, false)}
              />
            )}
          </Panel>
        ) : null}

        {delayedProjects ? (
          <Panel title="Delayed projects">
            {delayedProjects.length === 0 ? (
              <Text color="secondary">No open project is past its expected completion date.</Text>
            ) : (
              <DataTable
                label="Delayed projects"
                density="compact"
                columns={[
                  { key: "project", header: "Project" },
                  { key: "customer", header: "Customer" },
                  { key: "state", header: "Due" },
                ]}
                rows={projectRows(delayedProjects, true)}
              />
            )}
          </Panel>
        ) : null}

        {employees ? (
          <Panel title="Employees" actions={<Link href="/admin/employees">Manage employees</Link>}>
            <MetadataList>
              <MetadataListItem label="Active accounts">{employees.active}</MetadataListItem>
              <MetadataListItem label="Invitations not yet accepted">{employees.invited}</MetadataListItem>
              <MetadataListItem label="Deactivated accounts">{employees.deactivated}</MetadataListItem>
            </MetadataList>
          </Panel>
        ) : null}
      </Grid>
    </Page>
  );
}
