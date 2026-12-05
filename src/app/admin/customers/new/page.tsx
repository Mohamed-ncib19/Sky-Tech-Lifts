import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { CustomerForm } from "@/ui/record-forms";
import { PageHeader } from "@/ui/shell";
import { createCustomerAction } from "../actions";

export const metadata: Metadata = { title: "Add a customer" };

export default async function NewCustomerPage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "customer.manage")) notFound();
  return (
    <>
      <PageHeader title="Add a customer" crumbs={[{ label: "Clients & Buildings", href: "/admin/customers" }]} />
      <div className="panel max-w-3xl px-5 py-5">
        <CustomerForm action={createCustomerAction} />
      </div>
    </>
  );
}
