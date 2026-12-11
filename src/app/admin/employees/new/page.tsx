import { requireArea } from "@/modules/identity/session";
import { grantableRoles } from "@/modules/identity";
import { CreateEmployeeForm } from "@/ui/account-forms";
import { FormCard } from "@/ui/fields";
import { Page } from "@/ui/shell";
import { createEmployeeAction } from "../actions";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.newEmployee");

export default async function NewEmployeePage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  return (
    <Page title={t("meta.newEmployee")} crumbs={[{ label: t("pages.employees.title"), href: "/admin/employees" }]}>
      <FormCard>
        <CreateEmployeeForm action={createEmployeeAction} grantable={grantableRoles(session.ctx)} cancelHref="/admin/employees" />
      </FormCard>
    </Page>
  );
}
