import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getCustomer } from "@/server/services/customers";
import { BuildingForm, CUSTOMER_TYPES } from "@/ui/record-forms";
import { PageHeader } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import { addBuildingAction } from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const customer = await orNotFound(getCustomer(session.ctx, id));
  const details: [string, string | null][] = [
    ["Type", customer.customerType ? (CUSTOMER_TYPES[customer.customerType] ?? customer.customerType) : null],
    ["Phone", customer.phone],
    ["Email", customer.email],
    ["Address", customer.address],
    ["City", customer.city],
    ["Notes", customer.notes],
  ];

  return (
    <>
      <PageHeader title={customer.name} crumbs={[{ label: "Clients & Buildings", href: "/admin/customers" }]}>
        {can(session.ctx, "project.create") && customer.buildings.length > 0 ? (
          <Link href={`/admin/projects/new?customer=${customer.id}`} className="btn-primary">
            New project for this customer
          </Link>
        ) : null}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="panel px-5 py-5" aria-labelledby="details-heading">
          <h2 id="details-heading" className="text-lg">
            Details
          </h2>
          <dl className="mt-3 space-y-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-steel-600">{label}</dt>
                <dd className="whitespace-pre-line">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="space-y-6 lg:col-span-2">
          <section className="panel" aria-labelledby="buildings-heading">
            <h2 id="buildings-heading" className="px-5 pt-5 text-lg">
              Buildings
            </h2>
            {customer.buildings.length === 0 ? (
              <p className="px-5 py-4 text-steel-600">No buildings yet. Add the first one below.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left">
                  <thead className="border-b border-steel-200 text-sm text-steel-600">
                    <tr>
                      <th scope="col" className="px-5 py-2 font-medium">Building</th>
                      <th scope="col" className="px-5 py-2 font-medium">Address</th>
                      <th scope="col" className="px-5 py-2 font-medium">On-site contact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-steel-200">
                    {customer.buildings.map((building) => (
                      <tr key={building.id}>
                        <th scope="row" className="px-5 py-3 font-semibold">{building.name}</th>
                        <td className="px-5 py-3">{[building.address, building.city].filter(Boolean).join(", ") || "—"}</td>
                        <td className="px-5 py-3">
                          {[building.contactName, building.contactPhone].filter(Boolean).join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-steel-200 px-5 py-5">
              <h3 className="mb-3 font-semibold">Add a building</h3>
              <BuildingForm action={addBuildingAction.bind(null, customer.id)} />
            </div>
          </section>

          <section className="panel px-5 py-5" aria-labelledby="projects-heading">
            <h2 id="projects-heading" className="text-lg">
              Projects
            </h2>
            {customer.projects.length === 0 ? (
              <p className="mt-2 text-steel-600">No projects for this customer yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-steel-200">
                {customer.projects.map((project) => (
                  <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/admin/projects/${project.id}`} className="font-semibold text-brand underline">
                      {project.name}
                    </Link>
                    <span className="flex items-center gap-3 text-sm text-steel-600">
                      {project.reference}
                      <StatusBadge status={project.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
