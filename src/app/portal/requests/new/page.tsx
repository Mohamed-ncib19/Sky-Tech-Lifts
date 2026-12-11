import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { listPortalBuildings } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { FormCard } from "@/ui/fields";
import { EmptyState } from "@/ui/kpi";
import { MaintenanceRequestForm } from "@/ui/request-forms";
import { Page } from "@/ui/shell";
import { submitRequestAction } from "../../actions";

export const generateMetadata = pageTitle("meta.newRequest");

// The request form (CLP-08). Only the caller's own buildings and elevators are
// offered; the service checks the posted elevator again.
export default async function NewRequestPage({ searchParams }: PageProps<"/portal/requests/new">) {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const { elevator } = await searchParams;
  const buildings = (await listPortalBuildings(session.ctx))
    .filter((building) => building.elevators.length > 0)
    .map((building) => ({
      id: building.id,
      name: building.name,
      elevators: building.elevators.map((entry) => ({
        id: entry.id,
        label: [entry.reference, elevatorTypeLabel(entry.elevatorType, locale)].filter(Boolean).join(", "),
      })),
    }));

  return (
    <Page title={t("portal.requestMaintenance")} crumbs={[{ label: t("nav.requests"), href: "/portal/requests" }]}>
      {buildings.length === 0 ? (
        <EmptyState title={t("rq.noElevatorTitle")} description={t("rq.noElevatorDesc")} />
      ) : (
        <FormCard>
          <MaintenanceRequestForm
            cancelHref="/portal/requests"
            action={submitRequestAction}
            buildings={buildings}
            today={new Date().toISOString().slice(0, 10)}
            elevatorId={typeof elevator === "string" ? elevator : undefined}
          />
        </FormCard>
      )}
    </Page>
  );
}
