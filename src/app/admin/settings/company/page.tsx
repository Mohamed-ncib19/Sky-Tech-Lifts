import { notFound } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { emailDeliveryOn, whatsappDeliveryOn } from "@/modules/notifications";
import { getCompanyProfile } from "@/server/company";
import { can } from "@/server/policy/can";
import { Banner } from "@/ui/ds";
import { FormCard } from "@/ui/fields";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { saveCompanyAction } from "./actions";
import { CompanyForm } from "./company-form";

export const generateMetadata = pageTitle("settings.tab.company");

// The company's own details, for holders of "system.settings.manage". The
// banner says whether customers can be written to (payment reminders).
export default async function CompanySettingsPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "system.settings.manage")) notFound();
  const profile = await getCompanyProfile();
  const channels = [emailDeliveryOn() ? t("company.channel.email") : null, whatsappDeliveryOn() ? "WhatsApp" : null].filter(Boolean);
  return (
    <Page title={t("settings.tab.company")}>
      <SettingsTabs ctx={session.ctx} value="company" />
      <Banner
        status={channels.length ? "info" : "warning"}
        title={channels.length ? t("company.channelsOn", { channels: channels.join(", ") }) : t("company.channelsOff")}
        description={t("company.channelsNote")}
      />
      <FormCard label={t("settings.tab.company")}>
        <CompanyForm action={saveCompanyAction} profile={profile} />
      </FormCard>
    </Page>
  );
}
