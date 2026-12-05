import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { listEmployees } from "@/server/services/accounts";
import { PageHeader } from "@/ui/shell";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminHomePage() {
  const session = await requireArea("admin");
  const managesAccounts = can(session.ctx, "account.manage_employees") || can(session.ctx, "account.manage_admins");
  const employees = managesAccounts ? await listEmployees(session.ctx) : [];
  const count = (status: string) => employees.filter((e) => e.status === status).length;

  return (
    <>
      <PageHeader title="Dashboard" />
      {managesAccounts ? (
        <section className="panel max-w-md px-5 py-5" aria-labelledby="people-heading">
          <h2 id="people-heading" className="text-lg">
            Employees
          </h2>
          <dl className="mt-3 space-y-1">
            <div className="flex justify-between">
              <dt>Active accounts</dt>
              <dd className="font-semibold">{count("active")}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Invitations not yet accepted</dt>
              <dd className="font-semibold">{count("invited")}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Deactivated accounts</dt>
              <dd className="font-semibold">{count("deactivated")}</dd>
            </div>
          </dl>
          <Link href="/admin/employees" className="mt-4 inline-block font-semibold text-brand underline">
            Manage employees
          </Link>
        </section>
      ) : (
        <p className="panel px-5 py-8 text-steel-600">Nothing needs your attention right now.</p>
      )}
    </>
  );
}
