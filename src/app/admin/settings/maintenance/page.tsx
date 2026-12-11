import { notFound } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getChiefSettings } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { Banner } from "@/ui/ds";
import { FormCard } from "@/ui/fields";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { saveChiefSettingsAction } from "./actions";
import { ChiefSettingsForm } from "./chief-settings-form";

export const generateMetadata = pageTitle("settings.tab.maintenance");

// Who receives new maintenance and repair work, for holders of
// "maintenance.contract.manage". A chief is an employee with the role
// "Maintenance Chief" or "Repair Chief" (Employees).
export default async function MaintenanceSettingsPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "maintenance.contract.manage")) notFound();
  const { chiefs, defaults } = await getChiefSettings(session.ctx);
  const options = (list: { id: string; fullName: string; jobTitle: string | null }[]) =>
    list.map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }));
  return (
    <Page title={t("settings.tab.maintenance")}>
      <SettingsTabs ctx={session.ctx} value="maintenance" />
      <Banner status="info" title={t("chief.settingsBannerTitle")} description={t("chief.settingsBannerDesc")} />
      <FormCard label={t("settings.tab.maintenance")}>
        <ChiefSettingsForm action={saveChiefSettingsAction} maintenance={options(chiefs.maintenance)} repair={options(chiefs.repair)} defaults={defaults} />
      </FormCard>
    </Page>
  );
}
