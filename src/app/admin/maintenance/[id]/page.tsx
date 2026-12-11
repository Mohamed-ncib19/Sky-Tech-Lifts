import { MaintenanceRequestScreen } from "@/app/_maintenance/request-screen";
import { pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest } from "@/modules/maintenance";
import { orNotFound } from "../../form-helpers";

export const generateMetadata = pageTitle("meta.request");

// One request for the administration (MRQ-03..13); the screen is shared with
// the chief who leads the work (/field/maintenance/[id]).
export default async function MaintenanceRequestPage({ params }: PageProps<"/admin/maintenance/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));
  return <MaintenanceRequestScreen ctx={session.ctx} request={request} area="admin" />;
}
