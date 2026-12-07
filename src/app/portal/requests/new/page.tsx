import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { listPortalBuildings } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { EmptyState, Panel } from "@/ui/kpi";
import { MaintenanceRequestForm } from "@/ui/request-forms";
import { Page } from "@/ui/shell";
import { submitRequestAction } from "../../actions";

export const metadata: Metadata = { title: "Request maintenance" };

// The request form (CLP-08). Only the caller's own buildings and elevators are
// offered; the service checks the posted elevator again.
export default async function NewRequestPage({ searchParams }: PageProps<"/portal/requests/new">) {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const { elevator } = await searchParams;
  const fr = locale === "fr";
  const buildings = (await listPortalBuildings(session.ctx))
    .filter((building) => building.elevators.length > 0)
    .map((building) => ({
      id: building.id,
      name: building.name,
      elevators: building.elevators.map((entry) => ({
        id: entry.id,
        label: [entry.reference, entry.elevatorType].filter(Boolean).join(", "),
      })),
    }));

  return (
    <Page title={t("portal.requestMaintenance")} crumbs={[{ label: t("nav.requests"), href: "/portal/requests" }]}>
      {buildings.length === 0 ? (
        <EmptyState
          title={fr ? "Aucun ascenseur enregistré pour votre société" : "No elevator is registered for your company yet"}
          description={
            fr
              ? "Une demande porte sur un de vos ascenseurs. Ils apparaissent ici dès leur enregistrement."
              : "A request is made for one of your elevators. They appear here once they are registered."
          }
        />
      ) : (
        <Panel title={fr ? "Votre demande" : "Your request"}>
          <MaintenanceRequestForm
            action={submitRequestAction}
            buildings={buildings}
            today={new Date().toISOString().slice(0, 10)}
            elevatorId={typeof elevator === "string" ? elevator : undefined}
          />
        </Panel>
      )}
    </Page>
  );
}
