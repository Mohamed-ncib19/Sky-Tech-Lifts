import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getAdminDashboard } from "@/server/services/dashboard";
import { formatDate } from "@/ui/format";
import { EmptyState, KpiCard } from "@/ui/kpi";
import { PageHeader } from "@/ui/shell";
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

function ProjectList({ projects, late }: { projects: ProjectRow[]; late?: boolean }) {
  return (
    <ul className="divide-y divide-steel-200 border-t border-steel-200">
      {projects.map((project) => (
        <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
          <span className="min-w-0">
            <Link href={`/admin/projects/${project.id}`} className="font-semibold text-brand underline">
              {project.name}
            </Link>
            <span className="block text-sm text-steel-600">
              {project.reference}, {project.customer.name}
            </span>
          </span>
          {late ? (
            <span className="text-sm font-medium text-stop">Due {formatDate(project.expectedEndDate)}</span>
          ) : (
            <StatusBadge status={project.status} />
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function AdminHomePage() {
  const session = await requireArea("admin");
  const { projects, elevators, recentProjects, delayedProjects, employees } = await getAdminDashboard(session.ctx);

  if (!projects && !employees) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <EmptyState title="Nothing needs your attention right now">
          The figures for your role appear here once their module is available.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" />
      {projects && elevators ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <KpiCard
            label="Active projects"
            value={projects.active}
            href="/admin/projects"
            note={projects.delayed > 0 ? `${projects.delayed} delayed` : "None delayed"}
            tone={projects.delayed > 0 ? "alert" : "plain"}
          />
          <KpiCard label="Completed projects" value={projects.completed} />
          <KpiCard label="Elevators" value={elevators.total} />
          <KpiCard label="Installations in progress" value={elevators.installing} />
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {recentProjects ? (
          <section className="panel" aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="px-5 pb-3 pt-5 text-lg">
              Recent projects
            </h2>
            {recentProjects.length === 0 ? (
              <p className="px-5 pb-5 text-steel-600">
                No projects yet.{" "}
                {can(session.ctx, "project.create") ? (
                  <Link href="/admin/projects/new" className="font-semibold text-brand underline">
                    Create the first project
                  </Link>
                ) : null}
              </p>
            ) : (
              <ProjectList projects={recentProjects} />
            )}
          </section>
        ) : null}

        {delayedProjects ? (
          <section className="panel" aria-labelledby="delayed-heading">
            <h2 id="delayed-heading" className="px-5 pb-3 pt-5 text-lg">
              Delayed projects
            </h2>
            {delayedProjects.length === 0 ? (
              <p className="px-5 pb-5 text-steel-600">No open project is past its expected completion date.</p>
            ) : (
              <ProjectList projects={delayedProjects} late />
            )}
          </section>
        ) : null}

        {employees ? (
          <section className="panel px-5 py-5" aria-labelledby="people-heading">
            <h2 id="people-heading" className="text-lg">
              Employees
            </h2>
            <dl className="mt-3 space-y-1">
              <div className="flex justify-between">
                <dt>Active accounts</dt>
                <dd className="font-semibold tabular-nums">{employees.active}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Invitations not yet accepted</dt>
                <dd className="font-semibold tabular-nums">{employees.invited}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Deactivated accounts</dt>
                <dd className="font-semibold tabular-nums">{employees.deactivated}</dd>
              </div>
            </dl>
            <Link href="/admin/employees" className="mt-4 inline-block font-semibold text-brand underline">
              Manage employees
            </Link>
          </section>
        ) : null}
      </div>
    </>
  );
}
