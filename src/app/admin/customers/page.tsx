import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { listCustomers } from "@/server/services/customers";
import { EmptyState } from "@/ui/kpi";
import { CUSTOMER_TYPES } from "@/ui/record-forms";
import { PageHeader } from "@/ui/shell";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Clients & Buildings" };

export default async function CustomersPage() {
  const session = await requireArea("admin");
  const customers = await orNotFound(listCustomers(session.ctx));

  return (
    <>
      <PageHeader title="Clients & Buildings">
        <Link href="/admin/customers/new" className="btn-primary">
          Add a customer
        </Link>
      </PageHeader>
      {customers.length === 0 ? (
        <EmptyState title="No customers yet">
          Add the first customer, then its buildings. Projects and elevators are attached to a building.
        </EmptyState>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left">
            <thead className="border-b border-steel-200 text-sm text-steel-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Customer</th>
                <th scope="col" className="px-4 py-3 font-medium">Type</th>
                <th scope="col" className="px-4 py-3 font-medium">City</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Buildings</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Projects</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-200">
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <Link href={`/admin/customers/${customer.id}`} className="font-semibold text-brand underline">
                      {customer.name}
                    </Link>
                    {customer.phone ? <span className="block text-sm text-steel-600">{customer.phone}</span> : null}
                  </th>
                  <td className="px-4 py-3">
                    {customer.customerType ? (CUSTOMER_TYPES[customer.customerType] ?? customer.customerType) : "—"}
                  </td>
                  <td className="px-4 py-3">{customer.city ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{customer.buildingCount}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{customer.projectCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
