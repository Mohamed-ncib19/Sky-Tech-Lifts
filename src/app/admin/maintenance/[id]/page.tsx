import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest } from "@/modules/maintenance";
import { RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Maintenance request" };

export default async function MaintenanceRequestPage({ params }: PageProps<"/admin/maintenance/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));

  return (
    <Page title={request.reference} crumbs={[{ label: "Maintenance", href: "/admin/maintenance" }]}>
      <RequestView request={request} status={`request.${request.status}`} showCustomer />
    </Page>
  );
}
