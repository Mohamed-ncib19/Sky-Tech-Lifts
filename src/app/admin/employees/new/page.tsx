import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { grantableRoles } from "@/modules/identity";
import { CreateEmployeeForm } from "@/ui/account-forms";
import { Card } from "@/ui/ds";
import { Page } from "@/ui/shell";
import { createEmployeeAction } from "../actions";

export const metadata: Metadata = { title: "Add a person" };

export default async function NewEmployeePage() {
  const session = await requireArea("admin");
  return (
    <Page title="Add a person" crumbs={[{ label: "People", href: "/admin/employees" }]}>
      <Card maxWidth={760}>
        <CreateEmployeeForm action={createEmployeeAction} grantable={grantableRoles(session.ctx)} />
      </Card>
    </Page>
  );
}
