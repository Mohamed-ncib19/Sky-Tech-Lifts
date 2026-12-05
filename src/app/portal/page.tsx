import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { PageHeader } from "@/ui/shell";

export const metadata: Metadata = { title: "Overview" };

export default async function PortalHomePage() {
  const session = await requireArea("portal");
  return (
    <>
      <PageHeader title={`Hello, ${session.user.fullName}`} />
      <p className="panel px-5 py-8 text-steel-600">Your buildings and elevators will be listed here.</p>
    </>
  );
}
