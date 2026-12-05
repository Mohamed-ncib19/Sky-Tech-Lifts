import type { Metadata } from "next";
import Link from "next/link";
import { ROLES } from "@/domain/permissions";
import { requireArea } from "@/server/auth/session";
import { listEmployees } from "@/server/services/accounts";
import { PageHeader } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Employees" };

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default async function UsersPage() {
  const session = await requireArea("admin");
  const employees = await orNotFound(listEmployees(session.ctx));

  return (
    <>
      <PageHeader title="Employees">
        <Link href="/admin/employees/new" className="btn-primary">
          Add an employee
        </Link>
      </PageHeader>
      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left">
          <thead className="border-b border-steel-200 text-sm text-steel-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Name</th>
              <th scope="col" className="px-4 py-3 font-medium">Roles</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium">Last sign-in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-steel-200">
            {employees.map((employee) => (
              <tr key={employee.id}>
                <th scope="row" className="px-4 py-3 font-normal">
                  <Link href={`/admin/employees/${employee.id}`} className="font-semibold text-brand underline">
                    {employee.fullName}
                  </Link>
                  <span className="block text-sm text-steel-600">{employee.email}</span>
                </th>
                <td className="px-4 py-3">{employee.roles.map((role) => ROLES[role]).join(", ") || "No role"}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={employee.status} />
                </td>
                <td className="px-4 py-3 text-sm text-steel-600">
                  {employee.lastLoginAt ? dateFormat.format(employee.lastLoginAt) : "Never"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
