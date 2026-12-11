"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import type { CompanyProfile } from "@/server/company";
import { VStack } from "@/ui/ds";
import { AreaField, FieldGrid, FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, TextField } from "@/ui/fields";
import type { FormAction } from "@/ui/form-state";

// The company's details as printed on quotes, invoices, statements and the
// annual report, and the language of the messages sent to customers.
export function CompanyForm({ action, profile }: { action: FormAction; profile: CompanyProfile }) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("company.fs.identity")} description={t("company.fs.identityDesc")}>
            <TextField name="name" label={t("company.name")} defaultValue={profile.name} required />
            <FieldGrid>
              <TextField name="taxId" label={t("company.taxId")} defaultValue={profile.taxId} hint={t("company.taxIdHint")} />
              <TextField name="registry" label={t("company.registry")} defaultValue={profile.registry} />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("company.fs.contact")} description={t("company.fs.contactDesc")}>
            <FieldGrid>
              <TextField name="address" label={t("form.address")} defaultValue={profile.address} />
              <TextField name="city" label={t("col.city")} defaultValue={profile.city} />
              <TextField name="phone" label={t("form.phone")} type="tel" defaultValue={profile.phone} />
              <TextField name="email" label={t("form.email")} type="email" defaultValue={profile.email} />
              <TextField name="website" label={t("company.website")} defaultValue={profile.website} />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("company.fs.bank")} description={t("company.fs.bankDesc")}>
            <FieldGrid>
              <TextField name="bank" label={t("company.bank")} defaultValue={profile.bank} />
              <TextField name="rib" label={t("company.rib")} defaultValue={profile.rib} hint={t("company.ribHint")} />
            </FieldGrid>
          </FormSection>
          <FormSection title={t("company.fs.customers")} description={t("company.fs.customersDesc")}>
            <SelectField
              name="customerLanguage"
              label={t("company.language")}
              options={[
                { value: "fr", label: "Français" },
                { value: "en", label: "English" },
              ]}
              defaultValue={profile.customerLanguage}
              required
            />
            <AreaField name="quoteTerms" label={t("company.quoteTerms")} defaultValue={profile.quoteTerms} hint={t("company.quoteTermsHint")} rows={4} />
          </FormSection>
        </FormSections>
        <FormActions>
          <SubmitButton label={t("rec.saveChanges")} />
        </FormActions>
      </VStack>
    </form>
  );
}
