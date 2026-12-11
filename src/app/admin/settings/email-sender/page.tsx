import { notFound } from "next/navigation";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { emailDeliveryOn, getEmailSenderSettings } from "@/modules/notifications";
import { can } from "@/server/policy/can";
import { Banner } from "@/ui/ds";
import { formatDateTime } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { saveEmailSenderAction } from "./actions";
import { EmailSenderForm } from "./email-sender-form";

export const generateMetadata = pageTitle("settings.tab.email");

// The stored mail server settings, for holders of "system.settings.manage".
// The screen says plainly what sends mail today: the server's own settings.
export default async function EmailSenderSettingsPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "system.settings.manage")) notFound();
  const config = await getEmailSenderSettings(session.ctx);
  const delivering = emailDeliveryOn();

  return (
    <Page
      title={t("settings.tab.email")}>
      <SettingsTabs ctx={session.ctx} value="email-sender" />
      <Banner
        status={delivering ? "info" : "warning"}
        title={delivering ? t("mail.deliveryOn") : t("mail.deliveryOff")}
        description={t("mail.deliveryNote")}
      />
      <Panel
        title={t("mail.title")}
        subtitle={config ? t("mail.updated", { date: formatDateTime(config.updatedAt, locale) }) : t("mail.notSaved")}
        isRegion>
        <EmailSenderForm action={saveEmailSenderAction} config={config} />
      </Panel>
    </Page>
  );
}
