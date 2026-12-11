import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslator } from "@/i18n/server";
import { getSession, homePath } from "@/modules/identity/session";
import { Website } from "./_site/website";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslator();
  return { title: t("site.meta.title"), description: t("site.meta.description") };
}

// Visitors see the public website; people signed in go on to their own area
// (administration, field or client portal), as before.
export default async function RootPage() {
  const session = await getSession();
  if (session) redirect(homePath(session.ctx));
  return <Website />;
}
