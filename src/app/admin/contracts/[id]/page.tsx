import type { Metadata } from "next";
import { endContractAction, planInspectionAction } from "@/app/contract-actions";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { getContract, listMaintenanceAssignees } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { EndContractForm, InspectionForm } from "@/ui/contract-forms";
import { Banner, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Contract" };

const iso = (date: Date) => date.toISOString().slice(0, 10);

// One maintenance contract: the one step that comes next (plan a visit), what
// it covers, and the visits already planned under it.
export default async function ContractPage({ params }: PageProps<"/admin/contracts/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const contract = await orNotFound(getContract(session.ctx, id));
  const manages = can(session.ctx, "maintenance.contract.manage");
  const plans = can(session.ctx, "maintenance.schedule") && (contract.state === "active" || contract.state === "upcoming");
  const people =
    plans && can(session.ctx, "maintenance.assign")
      ? (await listMaintenanceAssignees(session.ctx)).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }))
      : [];
  const today = iso(new Date());
  const firstDay = iso(contract.startDate);

  return (
    <Page
      title={contract.reference}
      crumbs={[{ label: "Contracts", href: "/admin/contracts" }]}
      actions={
        manages && contract.state !== "ended" ? (
          <ActionDialog label="End contract" title="End this contract" description="It stays on record with the reason. Nothing more can be planned under it." variant="secondary">
            <EndContractForm action={endContractAction.bind(null, contract.id)} />
          </ActionDialog>
        ) : undefined
      }>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Contract state">
        <StatusBadge status={`contract.${contract.state}`} />
      </HStack>

      {contract.state === "ended" && contract.endedAt ? (
        <Banner
          status="warning"
          title={`Ended on ${formatDate(contract.endedAt)}${contract.endedByName ? ` by ${contract.endedByName}` : ""}`}
          description={contract.endReason ?? undefined}
        />
      ) : null}

      {plans ? (
        <Panel title="Next step" isRegion>
          <Text color="secondary">
            Plan an inspection or a preventive visit for an elevator of this contract. The client is told the date; the visit is then carried out and reported like any other.
          </Text>
          <HStack>
            <ActionDialog label="Plan a visit" title="Plan a visit under this contract" variant="primary" size="lg" icon="add" width={640}>
              <InspectionForm
                action={planInspectionAction.bind(null, contract.id)}
                elevators={contract.elevators.map((elevator) => ({ value: elevator.id, label: `${elevator.reference}, ${elevator.buildingName}` }))}
                people={people}
                today={today > firstDay ? today : firstDay}
                lastDay={contract.endDate ? formatDate(contract.endDate) : undefined}
              />
            </ActionDialog>
          </HStack>
        </Panel>
      ) : null}

      <Panel title="Contract" isRegion>
        <MetadataList>
          <MetadataListItem label="Customer">{contract.customerName}</MetadataListItem>
          <MetadataListItem label="First day">{formatDate(contract.startDate)}</MetadataListItem>
          <MetadataListItem label="Last day">{contract.endDate ? formatDate(contract.endDate) : "No end"}</MetadataListItem>
          <MetadataListItem label="Recorded">
            {formatDate(contract.createdAt)}
            {contract.createdByName ? ` by ${contract.createdByName}` : ""}
          </MetadataListItem>
        </MetadataList>
        {contract.terms ? <Text>{contract.terms}</Text> : <Text color="secondary">No terms were written down.</Text>}
      </Panel>

      <Panel title={`Elevators covered (${contract.elevators.length})`} isRegion regionLabel="Elevators covered">
        <RecordRows
          label="Elevators covered"
          rows={contract.elevators.map((elevator) => ({
            id: elevator.id,
            href: `/admin/elevators/${elevator.id}`,
            title: elevator.reference,
            detail: [elevator.buildingName, elevator.elevatorType].filter(Boolean).join(", "),
          }))}
        />
      </Panel>

      <Panel title="Visits planned under this contract" isRegion>
        {contract.inspections.length === 0 ? (
          <Text color="secondary">No visit planned yet.</Text>
        ) : (
          <RecordRows
            label="Visits planned under this contract"
            rows={contract.inspections.map((inspection) => ({
              id: inspection.requestId,
              href: `/admin/maintenance/${inspection.requestId}`,
              title: `${inspection.reference}, ${REQUEST_CATEGORIES[inspection.category]}`,
              detail: (
                <VStack gap={1}>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    {inspection.visitStatus ? <StatusBadge status={`visit.${inspection.visitStatus}`} /> : <StatusBadge status={`request.${inspection.requestStatus}`} />}
                    <Text type="supporting" color="secondary">
                      {inspection.elevatorReference}
                      {inspection.scheduledDate ? `, ${formatDate(inspection.scheduledDate)}${inspection.scheduledTime ? ` at ${inspection.scheduledTime}` : ""}` : ""}
                    </Text>
                  </HStack>
                </VStack>
              ),
            }))}
          />
        )}
      </Panel>
    </Page>
  );
}
