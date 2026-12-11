import { notFound } from "next/navigation";
import { categoryLabel, labelFor, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getPortalElevator } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { listPortalElevatorMaintenance } from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import { Button, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.elevator");

// One of the client's own elevators (CLP-04, MHI-03): what it is and its
// maintenance history. Another customer's elevator is "not found".
export default async function PortalElevatorPage({ params }: PageProps<"/portal/elevators/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const date = (value: Date) => formatDate(value, locale);
  const { id } = await params;
  const [elevator, history] = await Promise.all([getPortalElevator(session.ctx, id), listPortalElevatorMaintenance(session.ctx, id)]).catch(
    (error) => {
      if (error instanceof AppError) notFound();
      throw error;
    },
  );

  return (
    <Page
      title={elevator.reference}
      crumbs={[{ label: t("nav.buildings"), href: "/portal/buildings" }]}
      meta={
        <>
          <StatusBadge status={elevator.status} />
          <Text color="secondary">{elevator.buildingName}</Text>
        </>
      }
      actions={<Button label={t("meta.newRequest")} href={`/portal/requests/new?elevator=${elevator.id}`} variant="primary" />}>
      <Panel title={t("meta.elevator")} isRegion>
        <MetadataList>
          <MetadataListItem label={t("rec.building")}>{[elevator.buildingName, elevator.buildingAddress].filter(Boolean).join(", ")}</MetadataListItem>
          <MetadataListItem label={t("elevator.type")}>{elevatorTypeLabel(elevator.elevatorType, locale) ?? t("common.notRecorded")}</MetadataListItem>
          <MetadataListItem label={t("pe.makeModel")}>
            {[elevator.manufacturer, elevator.model].filter(Boolean).join(" ") || t("common.notRecorded")}
          </MetadataListItem>
          <MetadataListItem label={t("elevator.installedOn")}>{elevator.installationDate ? date(elevator.installationDate) : t("ui.notYet")}</MetadataListItem>
          <MetadataListItem label={t("form.warrantyUntil")}>{elevator.warrantyEnd ? date(elevator.warrantyEnd) : t("common.notRecorded")}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel title={t("elevator.history")} isRegion>
        {history.length === 0 ? (
          <EmptyState compact title={t("elevator.historyEmptyTitle")} description={t("pe.historyEmptyDesc")} />
        ) : (
          <RecordRows
            label={t("elevator.history")}
            rows={history.map((request) => ({
              id: request.id,
              href: `/portal/requests/${request.id}`,
              title: `${request.reference}, ${categoryLabel(request.category, locale)}`,
              detail: (
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusBadge status={`client.${request.status.key}`} />
                    <Text type="supporting" color="secondary">
                      {t("pe.askedOn", { date: date(request.createdAt) })}
                    </Text>
                  </HStack>
                  {request.visits.map((visit) => (
                    <Text key={visit.reference}>
                      {[
                        visit.completedOn ? t("elevator.completedOn", { date: date(visit.completedOn) }) : t("pe.completed"),
                        visit.outcome ? labelFor("outcome", visit.outcome, locale) : null,
                        visit.workPerformed,
                      ]
                        .filter(Boolean)
                        .join(". ")}
                    </Text>
                  ))}
                </VStack>
              ),
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
