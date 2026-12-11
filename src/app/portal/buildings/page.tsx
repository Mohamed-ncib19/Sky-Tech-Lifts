import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { listPortalBuildings } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { Button, HStack, Link, Text, VStack } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const generateMetadata = pageTitle("nav.buildings");

// The client's own buildings with their elevators (CLP-04). Read-only; each
// elevator offers the one action a client has: ask for maintenance.
export default async function PortalBuildingsPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const buildings = await listPortalBuildings(session.ctx);
  const fr = locale === "fr";

  return (
    <Page title={t("nav.buildings")}>
      {buildings.length === 0 ? (
        <EmptyState title={t("portal.noBuildings.title")} description={t("portal.noBuildings.desc")} />
      ) : (
        <VStack gap={4}>
          {buildings.map((building) => (
            <Panel key={building.id} title={building.name} isRegion>
              <Text type="supporting" color="secondary">
                {[building.address, building.city].filter(Boolean).join(", ") || t("common.notRecorded")}
              </Text>
              {building.elevators.length === 0 ? (
                <Text color="secondary">
                  {fr ? "Aucun ascenseur enregistré dans cet immeuble." : "No elevator is registered in this building yet."}
                </Text>
              ) : (
                <RecordRows
                  label={`${t("col.elevators")} — ${building.name}`}
                  rows={building.elevators.map((elevator) => ({
                    id: elevator.id,
                    title: <Link href={`/portal/elevators/${elevator.id}`}>{elevator.reference}</Link>,
                    detail: (
                      <VStack gap={2}>
                        <Text type="supporting" color="secondary">
                          {[elevatorTypeLabel(elevator.elevatorType, locale), elevator.manufacturer, elevator.model].filter(Boolean).join(", ") || t("common.notRecorded")}
                        </Text>
                        <HStack gap={2} wrap="wrap">
                          <StatusBadge status={elevator.status} />
                        </HStack>
                      </VStack>
                    ),
                    end: (
                      <Button
                        label={t("portal.requestMaintenance")}
                        href={`/portal/requests/new?elevator=${elevator.id}`}
                        variant="secondary"
                        size="sm"
                      />
                    ),
                  }))}
                />
              )}
            </Panel>
          ))}
        </VStack>
      )}
    </Page>
  );
}
