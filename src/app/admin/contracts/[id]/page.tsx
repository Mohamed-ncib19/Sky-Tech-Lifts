import { endContractAction, planInspectionAction, setContractLeadAction } from "@/app/contract-actions";
import { categoryLabel, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getContract, listChiefs, listMaintenanceAssignees } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { EndContractForm, InspectionForm } from "@/ui/contract-forms";
import { Banner, Button, Grid, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { ChiefForm } from "@/ui/visit-forms";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";

export const generateMetadata = pageTitle("meta.contract");

const iso = (date: Date) => date.toISOString().slice(0, 10);

// One maintenance contract: its state and dates in the header, the one step
// that comes next (plan a visit), then what it covers beside the visits
// already planned under it.
export default async function ContractPage({ params }: PageProps<"/admin/contracts/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const contract = await orNotFound(getContract(session.ctx, id));
  const manages = can(session.ctx, "maintenance.contract.manage");
  const plans = can(session.ctx, "maintenance.schedule") && (contract.state === "active" || contract.state === "upcoming");
  const people =
    plans && can(session.ctx, "maintenance.assign")
      ? (await listMaintenanceAssignees(session.ctx)).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }))
      : [];
  const chiefs = manages
    ? (await listChiefs(session.ctx)).maintenance.map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }))
    : [];
  const date = (value: Date | null) => formatDate(value, locale);
  const today = iso(new Date());
  const firstDay = iso(contract.startDate);
  const period = t("ui.dateRange", { from: date(contract.startDate), to: contract.endDate ? date(contract.endDate) : t("maint.noEnd") });

  return (
    <Page
      title={contract.reference}
      crumbs={[{ label: t("pages.contracts.title"), href: "/admin/contracts" }]}
      meta={
        <>
          <StatusBadge status={`contract.${contract.state}`} />
          <Text color="secondary">
            {contract.customerName} · {period}
          </Text>
        </>
      }
      actions={
        manages && contract.state !== "ended" ? (
          <ActionDialog label={t("ctr.end")} title={t("ctr.endTitle")} description={t("ctr.endDesc")} variant="secondary">
            <EndContractForm action={endContractAction.bind(null, contract.id)} />
          </ActionDialog>
        ) : undefined
      }>
      {contract.state === "ended" && contract.endedAt ? (
        <Banner
          status="warning"
          title={
            contract.endedByName
              ? t("ctr.endedBy", { date: date(contract.endedAt), name: contract.endedByName })
              : t("ctr.endedOn", { date: date(contract.endedAt) })
          }
          description={contract.endReason ?? undefined}
        />
      ) : null}

      {plans ? (
        <Panel title={t("common.nextStep")} isRegion>
          <Text color="secondary">{t("ctr.planHint")}</Text>
          <HStack>
            <ActionDialog label={t("ctr.planVisit")} title={t("ctr.planTitle")} variant="primary" size="lg" icon="add" width={640}>
              <InspectionForm
                action={planInspectionAction.bind(null, contract.id)}
                elevators={contract.elevators.map((elevator) => ({ value: elevator.id, label: `${elevator.reference}, ${elevator.buildingName}` }))}
                people={people}
                today={today > firstDay ? today : firstDay}
                lastDay={contract.endDate ? date(contract.endDate) : undefined}
              />
            </ActionDialog>
          </HStack>
        </Panel>
      ) : null}

      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
        <VStack gap={5}>
          <Panel title={t("meta.contract")} isRegion>
            <MetadataList>
              <MetadataListItem label={t("col.customer")}>{contract.customerName}</MetadataListItem>
              <MetadataListItem label={t("ctr.firstDay")}>{date(contract.startDate)}</MetadataListItem>
              <MetadataListItem label={t("ctr.lastDay")}>{contract.endDate ? date(contract.endDate) : t("maint.noEnd")}</MetadataListItem>
              <MetadataListItem label={t("ctr.recorded")}>
                {date(contract.createdAt)}
                {contract.createdByName ? ` ${t("ui.byName", { name: contract.createdByName })}` : ""}
              </MetadataListItem>
            </MetadataList>
            {contract.terms ? <Text>{contract.terms}</Text> : <Text color="secondary">{t("ctr.noTerms")}</Text>}
          </Panel>

          <Panel
            title={t("chief.titleMaintenance")}
            isRegion
            actions={
              manages && contract.state !== "ended" ? (
                <ActionDialog
                  label={contract.lead ? t("chief.change") : t("chief.give")}
                  title={contract.lead ? t("chief.change") : t("chief.give")}
                  description={t("chief.contractDesc")}
                  variant="secondary">
                  <ChiefForm
                    action={setContractLeadAction.bind(null, contract.id)}
                    chiefs={chiefs}
                    defaultValue={contract.lead?.id ?? null}
                    button={t("chief.save")}
                    hint={t("chief.contractHint")}
                  />
                </ActionDialog>
              ) : null
            }>
            <Text>{contract.lead ? contract.lead.name : t("chief.nobody")}</Text>
            <Text type="supporting" color="secondary">
              {contract.monthly ? t("chief.monthlyOn") : t("chief.monthlyOff")}
            </Text>
            {contract.projectId ? (
              <HStack>
                <Button label={t("chief.fromProject")} href={`/admin/projects/${contract.projectId}`} variant="secondary" size="sm" />
              </HStack>
            ) : null}
          </Panel>

          <Panel title={t("ctr.coveredCount", { count: contract.elevators.length })} isRegion regionLabel={t("ctr.elevatorsCovered")}>
            <RecordRows
              label={t("ctr.elevatorsCovered")}
              rows={contract.elevators.map((elevator) => ({
                id: elevator.id,
                href: `/admin/elevators/${elevator.id}`,
                title: elevator.reference,
                detail: [elevator.buildingName, elevatorTypeLabel(elevator.elevatorType, locale)].filter(Boolean).join(", "),
              }))}
            />
          </Panel>
        </VStack>

        <Panel title={t("ctr.visits")} isRegion>
          {contract.inspections.length === 0 ? (
            <Text color="secondary">{t("ctr.visitsEmpty")}</Text>
          ) : (
            <RecordRows
              label={t("ctr.visits")}
              rows={contract.inspections.map((inspection) => ({
                id: inspection.requestId,
                href: `/admin/maintenance/${inspection.requestId}`,
                title: `${inspection.reference}, ${categoryLabel(inspection.category, locale)}`,
                detail: (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    {inspection.visitStatus ? <StatusBadge status={`visit.${inspection.visitStatus}`} /> : <StatusBadge status={`request.${inspection.requestStatus}`} />}
                    <Text type="supporting" color="secondary">
                      {[
                        inspection.elevatorReference,
                        inspection.scheduledDate
                          ? inspection.scheduledTime
                            ? t("ui.dateAtTime", { date: date(inspection.scheduledDate), time: inspection.scheduledTime })
                            : date(inspection.scheduledDate)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </Text>
                  </HStack>
                ),
              }))}
            />
          )}
        </Panel>
      </Grid>
    </Page>
  );
}
