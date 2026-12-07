import { can, type AccessContext } from "@/server/policy/can";
import { PageTabs } from "./page-tabs";

// The settings screens, each for the people allowed to change it.
export const SETTINGS_SECTIONS = [
  { value: "project-stages", label: "Project stages", href: "/admin/settings/project-stages", permission: "system.settings.manage" },
  { value: "completion-evidence", label: "Completion evidence", href: "/admin/settings/completion-evidence", permission: "completion.configure_categories" },
  { value: "roles", label: "Roles and permissions", href: "/admin/settings/roles", permission: "role.manage" },
  { value: "email-sender", label: "Email sender", href: "/admin/settings/email-sender", permission: "system.settings.manage" },
] as const;

export const settingsSectionsOf = (ctx: AccessContext) => SETTINGS_SECTIONS.filter((section) => can(ctx, section.permission));

export function SettingsTabs({ ctx, value }: { ctx: AccessContext; value: (typeof SETTINGS_SECTIONS)[number]["value"] }) {
  const sections = settingsSectionsOf(ctx);
  if (sections.length < 2) return null;
  return <PageTabs label="Settings" value={value} tabs={sections.map(({ value: key, label, href }) => ({ value: key, label, href }))} />;
}
