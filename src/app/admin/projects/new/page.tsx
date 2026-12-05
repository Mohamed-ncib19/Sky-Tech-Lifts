import type { Metadata } from "next";
import Link from "next/link";
import { requireArea } from "@/server/auth/session";
import { listCustomerBuildings } from "@/server/services/customers";
import { EmptyState } from "@/ui/kpi";
import { ProjectForm } from "@/ui/record-forms";
import { PageHeader } from "@/ui/shell";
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
    <>
      <PageHeader title="New project" crumbs={[{ label: "Projects", href: "/admin/projects" }]} />
      {customers.length === 0 ? (
        <EmptyState title="Add a customer first">
          A project belongs to a customer and one of its buildings.{" "}
          <Link href="/admin/customers/new" className="font-semibold text-brand underline">
            Add a customer
          </Link>
        </EmptyState>
      ) : (
        <div className="panel max-w-3xl px-5 py-5">
          <ProjectForm
            action={createProjectAction}
            customers={customers}
            currency={DEFAULT_CURRENCY}
            initialCustomerId={initialCustomerId}
          />
        </div>
      )}
    </>
  );
}
