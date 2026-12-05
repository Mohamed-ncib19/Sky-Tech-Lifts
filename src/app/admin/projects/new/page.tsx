import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { listCustomerBuildings } from "@/server/services/customers";
import { Card } from "@/ui/ds";
import { ProjectForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";
import { createProjectAction } from "../actions";

export const metadata: Metadata = { title: "New project" };

// Default currency of new projects. Becomes a company setting with the finance module.
const DEFAULT_CURRENCY = "TND";

export default async function NewProjectPage({ searchParams }: PageProps<"/admin/projects/new">) {
  const session = await requireArea("admin");
  const customers = await orNotFound(listCustomerBuildings(session.ctx));
  const { customer } = await searchParams;
  const initialCustomerId = customers.find((c) => c.id === customer)?.id;

  return (
    <Page title="New project" crumbs={[{ label: "Projects", href: "/admin/projects" }]}>
      <Card maxWidth={760}>
        <ProjectForm
          action={createProjectAction}
          customers={customers}
          currency={DEFAULT_CURRENCY}
          initialCustomerId={initialCustomerId}
          canAddCustomer={can(session.ctx, "customer.manage")}
        />
      </Card>
    </Page>
  );
}
