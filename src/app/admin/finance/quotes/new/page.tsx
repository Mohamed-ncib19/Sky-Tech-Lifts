import { notFound } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { listCustomerOptions } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listProjectOptions } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { QuoteForm } from "@/ui/business-forms";
import { FormCard } from "@/ui/fields";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../../form-helpers";
import { createQuoteAction } from "../../quote-actions";

export const generateMetadata = pageTitle("quote.new");

export default async function NewQuotePage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "finance.manage")) notFound();
  const [customers, projects] = await orNotFound(Promise.all([listCustomerOptions(session.ctx), listProjectOptions(session.ctx)]));
  return (
    <Page title={t("quote.new")} crumbs={[{ label: t("pages.finance.title"), href: "/admin/finance?tab=quotes" }]}>
      <FormCard label={t("quote.one")} width={1080}>
        <QuoteForm
          cancelHref="/admin/finance?tab=quotes"
          action={createQuoteAction}
          customers={customers.map((customer) => ({ value: customer.id, label: customer.name }))}
          projects={projects.map((project) => ({ value: project.id, label: project.name, customerId: project.customerId }))}
        />
      </FormCard>
    </Page>
  );
}
