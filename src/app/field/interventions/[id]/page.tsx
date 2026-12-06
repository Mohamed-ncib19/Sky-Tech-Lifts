import type { Metadata } from "next";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { getMyIntervention } from "@/modules/maintenance";
import { EvidencePhoto } from "@/ui/completion-forms";
import { HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../../admin/form-helpers";

export const metadata: Metadata = { title: "Intervention" };

// One maintenance visit as the person who carries it out sees it (MEX-01):
// when and where, what to do, and what the client reported.
export default async function FieldInterventionPage({ params }: PageProps<"/field/interventions/[id]">) {
  const session = await requireArea("field");
  const { id } = await params;
  const visit = await orNotFound(getMyIntervention(session.ctx, id));
  const when = visit.scheduledTime ? `${formatDate(visit.scheduledDate)} at ${visit.scheduledTime}` : formatDate(visit.scheduledDate);

  return (
    <Page title={visit.reference} crumbs={[{ label: "Today", href: "/field" }]}>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Visit status">
        <StatusBadge status={`visit.${visit.status}`} />
        <StatusBadge status={`urgency.${visit.urgency}`} />
      </HStack>

      <Panel title="Appointment" isRegion>
        <VStack gap={1}>
          <Text weight="semibold">{when}</Text>
          <Text color="secondary">
            {visit.customerName}, {visit.buildingName}
          </Text>
        </VStack>
        <MetadataList>
          <MetadataListItem label="Address">{visit.buildingAddress ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="On-site contact">{visit.siteContact ?? "Not recorded"}</MetadataListItem>
          <MetadataListItem label="Elevator">
            {[visit.elevatorReference, visit.elevatorType, visit.elevatorMake].filter(Boolean).join(", ")}
          </MetadataListItem>
          <MetadataListItem label="Priority">{INTERVENTION_PRIORITIES[visit.priority]}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel title="What to do" isRegion>
        <Text>{visit.instructions ?? "No instructions were given."}</Text>
        {visit.internalNotes ? (
          <Text type="supporting" color="secondary">
            Note from the office: {visit.internalNotes}
          </Text>
        ) : null}
      </Panel>

      <Panel title="What the client reported" isRegion>
        <Text>{visit.description}</Text>
        <MetadataList>
          <MetadataListItem label="Request">{visit.requestReference}</MetadataListItem>
          <MetadataListItem label="Category">{REQUEST_CATEGORIES[visit.category]}</MetadataListItem>
          <MetadataListItem label="Client asked for">{formatDate(visit.preferredDate)}</MetadataListItem>
        </MetadataList>
        {visit.attachments.length > 0 ? (
          <HStack gap={4} wrap="wrap" vAlign="start">
            {visit.attachments.map((file) =>
              file.mimeType.startsWith("image/") ? (
                <EvidencePhoto key={file.fileId} href={`/api/files/${file.fileId}`} name={file.name} detail="Client photo" />
              ) : (
                <Link key={file.fileId} href={`/api/files/${file.fileId}`} isExternalLink>
                  {file.name}
                </Link>
              ),
            )}
          </HStack>
        ) : null}
      </Panel>
    </Page>
  );
}
