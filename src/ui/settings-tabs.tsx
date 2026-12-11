import { getTranslator } from "@/i18n/server";
import type { TranslationKey } from "@/i18n/dictionaries";
import { can, type AccessContext } from "@/server/policy/can";
import { PageTabs } from "./page-tabs";

// The settings screens, each for the people allowed to change it.
export const SETTINGS_SECTIONS = [
  { value: "company", label: "settings.tab.company", href: "/admin/settings/company", permission: "system.settings.manage" },
  { value: "project-stages", label: "settings.tab.stages", href: "/admin/settings/project-stages", permission: "system.settings.manage" },
  { value: "completion-evidence", label: "settings.tab.evidence", href: "/admin/settings/completion-evidence", permission: "completion.configure_categories" },
  { value: "maintenance", label: "settings.tab.maintenance", href: "/admin/settings/maintenance", permission: "maintenance.contract.manage" },
  { value: "roles", label: "settings.tab.roles", href: "/admin/settings/roles", permission: "role.manage" },
  { value: "email-sender", label: "settings.tab.email", href: "/admin/settings/email-sender", permission: "system.settings.manage" },
] as const satisfies readonly { value: string; label: TranslationKey; href: string; permission: string }[];

export const settingsSectionsOf = (ctx: AccessContext) => SETTINGS_SECTIONS.filter((section) => can(ctx, section.permission));

export async function SettingsTabs({ ctx, value }: { ctx: AccessContext; value: (typeof SETTINGS_SECTIONS)[number]["value"] }) {
  const sections = settingsSectionsOf(ctx);
  if (sections.length < 2) return null;
  const { t } = await getTranslator();
  return <PageTabs label={t("settings.title")} value={value} tabs={sections.map(({ value: key, label, href }) => ({ value: key, label: t(label), href }))} />;
}
