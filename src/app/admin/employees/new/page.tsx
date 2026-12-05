import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { grantableRoles } from "@/server/services/accounts";
import { CreateEmployeeForm } from "@/ui/account-forms";
import { PageHeader } from "@/ui/shell";
import { createEmployeeAction } from "../actions";

export const metadata: Metadata = { title: "Add an employee" };

export default async function NewUserPage() {
  const session = await requireArea("admin");
  return (
    <>
      <PageHeader title="Add an employee">
        <Link href="/admin/employees" className="btn-quiet">
          Back to employees
        </Link>
      </PageHeader>
      <div className="panel max-w-3xl px-5 py-5">
        <CreateEmployeeForm action={createEmployeeAction} grantable={grantableRoles(session.ctx)} />
      </div>
    </>
  );
}
