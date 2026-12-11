import { getTranslator, pageTitle } from "@/i18n/server";
import { listProjectChiefs } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { listCustomerBuildings } from "@/modules/customers";
import { FormCard } from "@/ui/fields";
import { ProjectForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";
import { createProjectAction } from "../actions";

export const generateMetadata = pageTitle("meta.newProject");

// Default currency of new projects. Becomes a company setting with the finance module.
const DEFAULT_CURRENCY = "TND";

// A document of several groups (customer and site, the project, its elevators):
// its own page at reading width, not a dialog (docs/REDESIGN_STRATEGY.md §6.4).
export default async function NewProjectPage({ searchParams }: PageProps<"/admin/projects/new">) {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const customers = await orNotFound(listCustomerBuildings(session.ctx));
  // The module checks "project.create" again on saving.
  const chiefs = can(session.ctx, "project.create") ? await listProjectChiefs() : [];
  const { customer } = await searchParams;
  const initialCustomerId = customers.find((c) => c.id === customer)?.id;

  return (
    <Page title={t("meta.newProject")} subtitle={t("project.new.intro")} crumbs={[{ label: t("pages.projects.title"), href: "/admin/projects" }]}>
      <FormCard>
        <ProjectForm
          cancelHref="/admin/projects"
          action={createProjectAction}
          customers={customers}
          currency={DEFAULT_CURRENCY}
          initialCustomerId={initialCustomerId}
          canAddCustomer={can(session.ctx, "customer.manage")}
          chiefs={chiefs}
        />
      </FormCard>
    </Page>
  );
}
