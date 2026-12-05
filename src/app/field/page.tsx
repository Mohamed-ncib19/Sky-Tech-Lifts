import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";

export const metadata: Metadata = { title: "Today" };

export default async function FieldHomePage() {
  const session = await requireArea("field");
  return (
    <Page title={`Hello, ${session.user.fullName}`}>
      <EmptyState
        title="No work is assigned to you yet"
        description="Projects, tasks and maintenance visits appear here as soon as an administrator assigns them."
      />
    </Page>
  );
}
