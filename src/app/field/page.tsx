import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { PageHeader } from "@/ui/shell";

export const metadata: Metadata = { title: "Today" };

export default async function FieldHomePage() {
  const session = await requireArea("field");
  return (
    <>
      <PageHeader title={`Hello, ${session.user.fullName}`} />
      <p className="panel px-5 py-8 text-steel-600">
        No work is assigned to you yet. Projects, tasks and maintenance visits appear here as soon as an
        administrator assigns them.
      </p>
    </>
  );
}
