"use client";

import { useActionState } from "react";
import { usePreferences } from "@/i18n/client";
import { VStack } from "@/ui/ds";
import { FormActions, FormMessages, FormSection, FormSections, SelectField, SubmitButton, type Option } from "@/ui/fields";
import type { FormAction } from "@/ui/form-state";

// The chief who receives new work of each kind. "none": the administration
// plans that work itself.
export function ChiefSettingsForm({
  action,
  maintenance,
  repair,
  defaults,
}: {
  action: FormAction;
  maintenance: Option[];
  repair: Option[];
  defaults: { maintenance: string | null; repair: string | null };
}) {
  const [state, formAction] = useActionState(action, undefined);
  const { t } = usePreferences();
  const none = { value: "none", label: t("chief.none") };
  return (
    <form action={formAction}>
      <VStack gap={6}>
        <FormMessages state={state} />
        <FormSections>
          <FormSection title={t("chief.titleMaintenance")} description={t("chief.settingsMaintenanceDesc")}>
            <SelectField
              name="maintenance"
              label={t("chief.defaultMaintenance")}
              options={[...maintenance, none]}
              defaultValue={defaults.maintenance ?? "none"}
              hint={maintenance.length === 0 ? t("chief.noneWithRoleMaintenance") : undefined}
              required
            />
          </FormSection>
          <FormSection title={t("chief.titleRepair")} description={t("chief.settingsRepairDesc")}>
            <SelectField
              name="repair"
              label={t("chief.defaultRepair")}
              options={[...repair, none]}
              defaultValue={defaults.repair ?? "none"}
              hint={repair.length === 0 ? t("chief.noneWithRoleRepair") : undefined}
              required
            />
          </FormSection>
        </FormSections>
        <FormActions>
          <SubmitButton label={t("rec.saveChanges")} />
        </FormActions>
      </VStack>
    </form>
  );
}
