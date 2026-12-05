import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";

export const metadata: Metadata = { title: "Overview" };

export default async function PortalHomePage() {
  const session = await requireArea("portal");
  return (
    <Page title={`Hello, ${session.user.fullName}`}>
      <EmptyState
        title="Nothing to show yet"
        description="Your buildings and elevators will be listed here once your supplier links them to your account."
      />
    </Page>
  );
}
