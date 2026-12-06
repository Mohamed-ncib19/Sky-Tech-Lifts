import { notFound, redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { settingsSectionsOf } from "@/ui/settings-tabs";

// "Settings" in the sidebar opens the first settings screen the person may change.
export default async function SettingsPage() {
  const session = await requireArea("admin");
  const [first] = settingsSectionsOf(session.ctx);
  if (!first) notFound();
  redirect(first.href);
}
