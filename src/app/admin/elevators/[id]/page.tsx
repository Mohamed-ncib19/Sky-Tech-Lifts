import { categoryLabel, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { getElevator } from "@/modules/projects";
import { listElevatorMaintenance } from "@/modules/maintenance";
import { listDocuments } from "@/modules/documents";
import { listMaterialsOf } from "@/modules/inventory";
import { orNotFound } from "../../form-helpers";
import { updateElevatorAction } from "../../projects/extra-actions";
import { ActionDialog } from "@/ui/action-dialog";
import { Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { PageTabs } from "@/ui/page-tabs";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { EditProfileForm } from "./edit-profile-form";
import { formatDate, formatMoney } from "@/ui/format";
import { DocumentsPanel, MaterialsPanel } from "../../projects/panels";

export const generateMetadata = pageTitle("meta.elevator");

const TABS = ["overview", "history", "documents", "materials"] as const;
type TabKey = (typeof TABS)[number];

// One elevator, seen across projects (P2-020 / P3-001): its technical profile,
// where it is, its maintenance history, its documents and its materials. The
// profile is edited in a drawer, beside the page it belongs to.
export default async function ElevatorPage({ params, searchParams }: PageProps<"/admin/elevators/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const { tab: requested } = await searchParams;
  const tab: TabKey = TABS.find((key) => key === requested) ?? "overview";
  const elevator = await orNotFound(getElevator(session.ctx, id));
  const seesMaterials = can(session.ctx, "inventory.manage") || can(session.ctx, "project.view_all") || can(session.ctx, "finance.view");
  const seesMaintenance = can(session.ctx, "maintenance.request.review") || can(session.ctx, "maintenance.view_all");
  const mayEdit = can(session.ctx, "project.create");
  const base = `/admin/elevators/${elevator.id}`;
  const none = t("common.notRecorded");

  const [maintenance, documents, materials] = await Promise.all([
    tab === "history" ? listElevatorMaintenance(session.ctx, id) : null,
    tab === "documents" ? listDocuments(session.ctx, { elevatorId: id }) : null,
    tab === "materials" && seesMaterials ? listMaterialsOf(session.ctx, { elevatorId: id }) : null,
  ]);

  const capacity =
    [
      elevator.capacityKg ? t("elevator.kg", { value: elevator.capacityKg }) : null,
      elevator.capacityPassengers ? t("elevator.passengers", { value: elevator.capacityPassengers }) : null,
    ]
      .filter(Boolean)
      .join(", ") || none;
  const warranty =
    elevator.warrantyStart || elevator.warrantyEnd
      ? t("ui.dateRange", { from: formatDate(elevator.warrantyStart, locale), to: formatDate(elevator.warrantyEnd, locale) })
      : none;

  const edit = mayEdit ? (
    <ActionDialog container="drawer" label={t("elevator.edit")} title={t("elevator.editTitle", { reference: elevator.reference })} variant="secondary">
      <EditProfileForm action={updateElevatorAction.bind(null, id)} elevator={elevator} currency="TND" />
    </ActionDialog>
  ) : null;

  return (
    <Page
      title={elevator.reference}
      crumbs={[{ label: t("pages.elevators.title"), href: "/admin/elevators" }]}
      actions={edit}
      meta={
        <>
          <StatusBadge status={elevator.status} />
          <Text color="secondary">{[elevator.customerName, elevator.buildingName].filter(Boolean).join(" · ")}</Text>
          {elevator.projectId ? (
            <Link href={`/admin/projects/${elevator.projectId}`}>
              {elevator.projectName} ({elevator.projectReference})
            </Link>
          ) : null}
        </>
      }>
      <PageTabs
        label={t("elevator.tabs")}
        value={tab}
        tabs={[
          { value: "overview", label: t("nav.overview"), href: base },
          { value: "history", label: t("elevator.history"), href: `${base}?tab=history` },
          { value: "documents", label: t("ui.documents"), href: `${base}?tab=documents` },
          ...(seesMaterials ? [{ value: "materials", label: t("col.materials"), href: `${base}?tab=materials` }] : []),
        ]}
      />

      {tab === "overview" ? (
        <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={5} align="start">
          <Panel title={t("elevator.profile")} isRegion>
            <MetadataList>
              <MetadataListItem label={t("elevator.type")}>{elevatorTypeLabel(elevator.elevatorType, locale) ?? none}</MetadataListItem>
              <MetadataListItem label={t("elevator.manufacturer")}>{elevator.manufacturer ?? none}</MetadataListItem>
              <MetadataListItem label={t("elevator.model")}>{elevator.model ?? none}</MetadataListItem>
              <MetadataListItem label={t("elevator.serial")}>{elevator.serialNumber ?? none}</MetadataListItem>
              {elevator.unitPrice !== null || mayEdit ? (
                <MetadataListItem label={t("elevator.price", { currency: "TND" })}>
                  {elevator.unitPrice !== null ? formatMoney(elevator.unitPrice, "TND") : t("elevator.priceNotSet")}
                </MetadataListItem>
              ) : null}
              <MetadataListItem label={t("project.elevators.capacity")}>{capacity}</MetadataListItem>
              <MetadataListItem label={t("elevator.floorsServed")}>{elevator.floorsServed ?? none}</MetadataListItem>
              <MetadataListItem label={t("elevator.speed")}>{elevator.speedMps ? t("elevator.mps", { value: elevator.speedMps }) : none}</MetadataListItem>
              <MetadataListItem label={t("elevator.installedOn")}>{elevator.installationDate ? formatDate(elevator.installationDate, locale) : none}</MetadataListItem>
              <MetadataListItem label={t("handover.warranty")}>{warranty}</MetadataListItem>
              <MetadataListItem label={t("elevator.specifications")}>
                {elevator.specifications.length === 0 ? (
                  none
                ) : (
                  <VStack gap={0}>
                    {elevator.specifications.map((spec: { name: string; value: string }) => (
                      <Text key={spec.name}>
                        {spec.name}: {spec.value}
                      </Text>
                    ))}
                  </VStack>
                )}
              </MetadataListItem>
            </MetadataList>
          </Panel>

          <Panel title={t("elevator.where")} isRegion>
            <MetadataList>
              <MetadataListItem label={t("col.customer")}>{elevator.customerName}</MetadataListItem>
              <MetadataListItem label={t("col.buildings")}>
                {elevator.buildingName}
                {elevator.buildingAddress ? `, ${elevator.buildingAddress}` : ""}
              </MetadataListItem>
              <MetadataListItem label={t("col.project")}>
                {elevator.projectId ? (
                  <Link href={`/admin/projects/${elevator.projectId}`}>{elevator.projectName}</Link>
                ) : (
                  <Text color="secondary">{t("elevator.noProject")}</Text>
                )}
              </MetadataListItem>
              <MetadataListItem label={t("col.status")}>
                <StatusBadge status={elevator.status} />
              </MetadataListItem>
            </MetadataList>
          </Panel>
        </Grid>
      ) : null}

      {tab === "history" ? (
        <Panel title={t("elevator.history")} isRegion>
          {maintenance === null ? null : maintenance.length === 0 ? (
            <EmptyState compact title={t("elevator.historyEmptyTitle")} description={t("elevator.historyEmptyDesc")} />
          ) : (
            <RecordRows
              label={t("elevator.history")}
              rows={maintenance.flatMap((request) => {
                const href = seesMaintenance ? `/admin/maintenance/${request.id}` : undefined;
                const category = categoryLabel(request.category, locale);
                return request.visits.length === 0
                  ? [
                      {
                        id: `request-${request.id}`,
                        href,
                        title: (
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <Text weight="semibold" className="font-condensed tabular-nums">
                              {request.reference}
                            </Text>
                            <Text color="secondary">{category}</Text>
                          </HStack>
                        ),
                        detail: (
                          <VStack gap={1}>
                            <HStack gap={2} vAlign="center" wrap="wrap">
                              <StatusBadge status={`request.${request.status}`} />
                              <Text type="supporting" color="secondary">
                                {t("elevator.requestedOn", { date: formatDate(request.createdAt, locale) })}
                                {request.preferredDate ? ` · ${t("portal.askedFor", { date: formatDate(request.preferredDate, locale) })}` : ""}
                              </Text>
                            </HStack>
                          </VStack>
                        ),
                      },
                    ]
                  : request.visits.map((visit) => ({
                      id: visit.id,
                      href,
                      title: (
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Text weight="semibold" className="font-condensed tabular-nums">
                            {visit.reference}
                          </Text>
                          <Text color="secondary">
                            {request.reference} · {category}
                          </Text>
                        </HStack>
                      ),
                      detail: (
                        <VStack gap={1}>
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <StatusBadge status={`visit.${visit.status}`} />
                            <Text type="supporting" color="secondary">
                              {[
                                visit.completedOn
                                  ? t("elevator.completedOn", { date: formatDate(visit.completedOn, locale) })
                                  : visit.scheduledDate
                                    ? t("elevator.scheduledOn", { date: formatDate(visit.scheduledDate, locale) })
                                    : null,
                                visit.assigneeName,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </HStack>
                          {visit.workPerformed ? <Text>{visit.workPerformed}</Text> : null}
                          {visit.recommendations ? (
                            <Text type="supporting" color="secondary">
                              {visit.recommendations}
                            </Text>
                          ) : null}
                        </VStack>
                      ),
                    }));
              })}
            />
          )}
        </Panel>
      ) : null}

      {tab === "documents" && documents ? (
        <DocumentsPanel documents={documents} mayUpload={can(session.ctx, "document.upload")} target={{ elevatorId: id }} path={base} />
      ) : null}

      {tab === "materials" && materials ? <MaterialsPanel materials={materials} /> : null}
    </Page>
  );
}

