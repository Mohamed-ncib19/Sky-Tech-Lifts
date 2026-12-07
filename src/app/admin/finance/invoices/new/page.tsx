import type { Metadata } from "next";
import { listCustomerOptions } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listProjectOptions } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { InvoiceForm } from "@/ui/business-forms";
import { Card } from "@/ui/ds";
import { Page } from "@/ui/shell";
import { notFound } from "next/navigation";
import { orNotFound } from "../../../form-helpers";
import { createInvoiceAction } from "../../actions";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "finance.manage")) notFound();
  const [customers, projects] = await orNotFound(Promise.all([listCustomerOptions(session.ctx), listProjectOptions(session.ctx)]));
  return (
    <Page title="New invoice" crumbs={[{ label: "Finance", href: "/admin/finance" }]}>
      <Card role="region" aria-label="Invoice">
        <InvoiceForm
          action={createInvoiceAction}
          customers={customers.map((customer) => ({ value: customer.id, label: customer.name }))}
          projects={projects.map((project) => ({ value: project.id, label: project.name, customerId: project.customerId }))}
        />
      </Card>
    </Page>
  );
}
