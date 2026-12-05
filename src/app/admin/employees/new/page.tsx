import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { grantableRoles } from "@/server/services/accounts";
import { CreateEmployeeForm } from "@/ui/account-forms";
import { Card } from "@/ui/ds";
import { Page } from "@/ui/shell";
import { createEmployeeAction } from "../actions";

export const metadata: Metadata = { title: "Add an employee" };

export default async function NewEmployeePage() {
  const session = await requireArea("admin");
  return (
    <Page title="Add an employee" crumbs={[{ label: "Employees", href: "/admin/employees" }]}>
      <Card maxWidth={760}>
        <CreateEmployeeForm action={createEmployeeAction} grantable={grantableRoles(session.ctx)} />
      </Card>
    </Page>
  );
}
