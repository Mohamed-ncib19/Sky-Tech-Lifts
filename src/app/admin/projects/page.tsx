import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { listProjects } from "@/server/services/projects";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { PageHeader } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const session = await requireArea("admin");
  const projects = await listProjects(session.ctx);
  const canCreate = can(session.ctx, "project.create");

  return (
    <>
      <PageHeader title="Projects">
        {canCreate ? (
          <Link href="/admin/projects/new" className="btn-primary">
            New project
          </Link>
        ) : null}
      </PageHeader>
      {projects.length === 0 ? (
        <EmptyState title="No projects yet">
          {canCreate
            ? "A project needs a customer and a building. Create those first, then the project."
            : "No project is visible to you."}
        </EmptyState>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left">
            <thead className="border-b border-steel-200 text-sm text-steel-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Project</th>
                <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                <th scope="col" className="px-4 py-3 font-medium">Stage</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium">Expected completion</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Elevators</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-200">
              {projects.map((project) => (
                <tr key={project.id}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <Link href={`/admin/projects/${project.id}`} className="font-semibold text-brand underline">
                      {project.name}
                    </Link>
                    <span className="block text-sm text-steel-600">{project.reference}</span>
                  </th>
                  <td className="px-4 py-3">
                    {project.customerName}
                    <span className="block text-sm text-steel-600">{project.buildingName}</span>
                  </td>
                  <td className="px-4 py-3">{project.stageLabel}</td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      <StatusBadge status={project.status} />
                      {project.delayed ? <StatusBadge status="delayed" /> : null}
                    </span>
                  </td>
                  <td className="px-4 py-3">{formatDate(project.expectedEndDate)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{project.elevatorCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
