import { notFound } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { FormCard } from "@/ui/fields";
import { CustomerForm } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { createCustomerAction } from "../actions";

export const generateMetadata = pageTitle("meta.newCustomer");

export default async function NewCustomerPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "customer.manage")) notFound();
  return (
    <Page title={t("meta.newCustomer")} crumbs={[{ label: t("pages.customers.title"), href: "/admin/customers" }]}>
      <FormCard>
        <CustomerForm action={createCustomerAction} cancelHref="/admin/customers" />
      </FormCard>
    </Page>
  );
}
