import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { Card } from "@/ui/ds";
import { CustomerForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { createCustomerAction } from "../actions";

export const metadata: Metadata = { title: "Add a customer" };

export default async function NewCustomerPage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "customer.manage")) notFound();
  return (
    <Page title="Add a customer" crumbs={[{ label: "Clients & Buildings", href: "/admin/customers" }]}>
      <Card maxWidth={760}>
        <CustomerForm action={createCustomerAction} />
      </Card>
    </Page>
  );
}
