import type { Metadata } from "next";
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
  const session = await requireArea("portal");
  const { elevator } = await searchParams;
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
    <Page title="Request maintenance" crumbs={[{ label: "Requests", href: "/portal/requests" }]}>
      {buildings.length === 0 ? (
        <EmptyState
          title="No elevator is registered for your company yet"
          description="A request is made for one of your elevators. They appear here once they are registered."
        />
      ) : (
        <Panel title="Your request">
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
