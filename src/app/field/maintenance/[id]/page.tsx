import { MaintenanceRequestScreen } from "@/app/_maintenance/request-screen";
import { pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest } from "@/modules/maintenance";
import { orNotFound } from "@/app/admin/form-helpers";

export const generateMetadata = pageTitle("meta.request");

// A request given to the chief who opens it: the same screen as the
// administration's, with the steps of the chief (date, technician, report).
// Not theirs: not found (the service checks it).
export default async function ChiefRequestPage({ params }: PageProps<"/field/maintenance/[id]">) {
  const session = await requireArea("field");
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));
  return <MaintenanceRequestScreen ctx={session.ctx} request={request} area="field" />;
}
