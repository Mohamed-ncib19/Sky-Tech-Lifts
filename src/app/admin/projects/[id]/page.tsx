import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getProject } from "@/server/services/projects";
import { formatDate, formatMoney } from "@/ui/format";
import { ElevatorForm } from "@/ui/record-forms";
import { PageHeader } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import { addElevatorAction } from "../actions";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/admin/projects/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const project = await orNotFound(getProject(session.ctx, id));
  const seesCustomers = can(session.ctx, "customer.manage");

  return (
    <>
      <PageHeader title={project.name} crumbs={[{ label: "Projects", href: "/admin/projects" }]} />
      <p className="-mt-3 mb-6 flex flex-wrap items-center gap-3 text-steel-600">
        <span className="font-medium text-graphite">{project.reference}</span>
        <StatusBadge status={project.status} />
        {project.delayed ? <StatusBadge status="delayed" /> : null}
        <span>Stage: {project.stage.label}</span>
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="panel px-5 py-5" aria-labelledby="overview-heading">
          <h2 id="overview-heading" className="text-lg">
            Overview
          </h2>
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="text-sm text-steel-600">Customer</dt>
              <dd>
                {seesCustomers ? (
                  <Link href={`/admin/customers/${project.customer.id}`} className="font-semibold text-brand underline">
                    {project.customer.name}
                  </Link>
                ) : (
                  project.customer.name
                )}
                {project.customer.phone ? (
                  <span className="block text-sm text-steel-600">{project.customer.phone}</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-steel-600">Building</dt>
              <dd>
                {project.building.name}
                <span className="block text-sm text-steel-600">
                  {[project.building.address, project.building.city].filter(Boolean).join(", ")}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-steel-600">Start date</dt>
              <dd>{formatDate(project.startDate)}</dd>
            </div>
            <div>
              <dt className="text-sm text-steel-600">Expected completion</dt>
              <dd>{formatDate(project.expectedEndDate)}</dd>
            </div>
            {project.contractValue !== null ? (
              <div>
                <dt className="text-sm text-steel-600">Contract value</dt>
                <dd className="tabular-nums">{formatMoney(project.contractValue, project.currency)}</dd>
              </div>
            ) : null}
            {project.description ? (
              <div>
                <dt className="text-sm text-steel-600">Description</dt>
                <dd className="whitespace-pre-line">{project.description}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className="panel lg:col-span-2" aria-labelledby="elevators-heading">
          <h2 id="elevators-heading" className="px-5 pt-5 text-lg">
            Elevators
          </h2>
          {project.elevators.length === 0 ? (
            <p className="px-5 py-4 text-steel-600">
              No elevators yet. {project.canEdit ? "Add each elevator of this project below." : ""}
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left">
                <thead className="border-b border-steel-200 text-sm text-steel-600">
                  <tr>
                    <th scope="col" className="px-5 py-2 font-medium">Reference</th>
                    <th scope="col" className="px-5 py-2 font-medium">Type</th>
                    <th scope="col" className="px-5 py-2 font-medium">Manufacturer</th>
                    <th scope="col" className="px-5 py-2 text-right font-medium">Capacity</th>
                    <th scope="col" className="px-5 py-2 text-right font-medium">Floors</th>
                    <th scope="col" className="px-5 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-steel-200">
                  {project.elevators.map((elevator) => (
                    <tr key={elevator.id}>
                      <th scope="row" className="whitespace-nowrap px-5 py-3 font-semibold">{elevator.reference}</th>
                      <td className="px-5 py-3">{elevator.elevatorType ?? "—"}</td>
                      <td className="px-5 py-3">
                        {[elevator.manufacturer, elevator.model].filter(Boolean).join(" ") || "—"}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {elevator.capacityKg ? `${elevator.capacityKg} kg` : "—"}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">{elevator.floorsServed ?? "—"}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={elevator.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {project.canEdit ? (
            <div className="border-t border-steel-200 px-5 py-5">
              <h3 className="mb-3 font-semibold">Add an elevator</h3>
              <ElevatorForm action={addElevatorAction.bind(null, project.id)} />
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
