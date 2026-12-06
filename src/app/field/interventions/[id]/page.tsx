import type { Metadata } from "next";
import {
  addPartAction,
  addVisitPhotosAction,
  removePartAction,
  removeVisitPhotoAction,
  reportAction,
  startVisitAction,
} from "@/app/maintenance-actions";
import { INTERVENTION_PRIORITIES } from "@/domain/maintenance-intervention";
import { PHOTO_PHASES } from "@/domain/maintenance-report";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { getMyIntervention } from "@/modules/maintenance";
import { ActionDialog } from "@/ui/action-dialog";
import { EvidencePhoto } from "@/ui/completion-forms";
import { Banner, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { PartForm, ReportForm, VisitPhotosForm } from "@/ui/report-forms";
import { ReportBody, partText } from "@/ui/report-view";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../../admin/form-helpers";

export const metadata: Metadata = { title: "Intervention" };

// One maintenance visit as the person who carries it out sees it (MEX-01..05):
// the one step that comes next (start, write and send the report), then when
// and where, what to do, and what the client reported.
export default async function FieldInterventionPage({ params }: PageProps<"/field/interventions/[id]">) {
  const session = await requireArea("field");
  const { id } = await params;
  const visit = await orNotFound(getMyIntervention(session.ctx, id));
  const when = visit.scheduledTime ? `${formatDate(visit.scheduledDate)} at ${visit.scheduledTime}` : formatDate(visit.scheduledDate);
  const writing = visit.status === "in_progress" || visit.status === "correction_requested";
  const report = visit.report;
  const bound = [visit.requestId, visit.id] as const;

  return (
    <Page title={visit.reference} crumbs={[{ label: "Today", href: "/field" }]}>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Visit status">
        <StatusBadge status={`visit.${visit.status}`} />
        <StatusBadge status={`urgency.${visit.urgency}`} />
      </HStack>

      {visit.status === "assigned" ? (
        <Panel title="Next step" isRegion>
          <Text color="secondary">Confirm when you begin the work on site. The client then reads that the visit is in progress.</Text>
          <ButtonForm action={startVisitAction.bind(null, ...bound)} label="Start the visit" variant="primary" size="lg" />
        </Panel>
      ) : null}

      {visit.status === "pending_admin_validation" ? (
        <Banner status="info" title="Report sent" description="It waits for validation by the office. You are told the result." />
      ) : null}
      {visit.status === "completed" ? <Banner status="success" title="Visit completed" description="The report was approved." /> : null}
      {visit.status === "correction_requested" && report?.returned ? (
        <Banner
          status="warning"
          title={report.returned.decision === "info_requested" ? "The office has a question" : "The report was returned"}
          description={report.returned.reason ?? undefined}
        />
      ) : null}

      {writing && report ? (
        <>
          <Panel
            title="Photographs"
            isRegion
            actions={
              <ActionDialog label="Add photographs" title="Add photographs" description="Before, during or after the work." variant="secondary" icon="add">
                <VisitPhotosForm action={addVisitPhotosAction.bind(null, ...bound)} />
              </ActionDialog>
            }>
            {visit.photos.length === 0 ? (
              <Text color="secondary">No photograph yet. Take one before and one after the work.</Text>
            ) : (
              <HStack gap={4} wrap="wrap" vAlign="start">
                {visit.photos.map((photo) => (
                  <VStack gap={2} key={photo.id}>
                    <EvidencePhoto href={`/api/files/${photo.fileId}`} name={photo.name} detail={PHOTO_PHASES[photo.phase]} />
                    {photo.frozen ? (
                      <Text type="supporting" color="secondary">
                        Sent with an earlier version
                      </Text>
                    ) : (
                      <ButtonForm action={removeVisitPhotoAction.bind(null, ...bound, photo.id)} label={`Remove ${photo.name}`} />
                    )}
                  </VStack>
                ))}
              </HStack>
            )}
          </Panel>

          <Panel
            title="Parts used"
            isRegion
            actions={
              <ActionDialog label="Add a part" title="Add a part" description="A part you replaced or consumed." variant="secondary" icon="add">
                <PartForm action={addPartAction.bind(null, ...bound)} />
              </ActionDialog>
            }>
            {report.parts.length === 0 ? (
              <Text color="secondary">No part listed. Add each part you replaced or consumed.</Text>
            ) : (
              <RecordRows
                label="Parts used"
                rows={report.parts.map((part, index) => ({
                  id: `${index}:${part.name}`,
                  title: partText(part),
                  end: <ButtonForm action={removePartAction.bind(null, ...bound, index)} label={`Remove ${part.name}`} />,
                }))}
              />
            )}
          </Panel>

          <Panel title={report.versionNo > 1 ? `Report, version ${report.versionNo}` : "Report"} isRegion regionLabel="Report">
            <Text color="secondary">Add the photographs and the parts first. Sending the report hands it to the office; it can no longer be changed.</Text>
            <ReportForm key={`${report.versionNo}:${visit.status}`} action={reportAction.bind(null, ...bound)} report={report} />
          </Panel>
        </>
      ) : null}

      {!writing && report && report.status !== "draft" ? (
        <Panel title={report.versionNo > 1 ? `Report, version ${report.versionNo}` : "Report"} isRegion regionLabel="Report">
          <ReportBody label={`Report ${visit.reference}`} report={report} />
        </Panel>
      ) : null}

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

      <Panel title="Earlier maintenance of this elevator" isRegion>
        {visit.history.length === 0 ? (
          <Text color="secondary">No earlier maintenance on record for {visit.elevatorReference}.</Text>
        ) : (
          <RecordRows
            label="Earlier maintenance of this elevator"
            rows={visit.history.map((entry) => ({
              id: entry.id,
              title: `${formatDate(entry.completedOn)}, ${REQUEST_CATEGORIES[entry.category]}`,
              detail: (
                <VStack gap={1}>
                  <Text>{entry.workPerformed}</Text>
                  {entry.technicalFindings ? (
                    <Text type="supporting" color="secondary">
                      Findings: {entry.technicalFindings}
                    </Text>
                  ) : null}
                  {entry.recommendations ? (
                    <Text type="supporting" color="secondary">
                      Recommended: {entry.recommendations}
                    </Text>
                  ) : null}
                </VStack>
              ),
            }))}
          />
        )}
      </Panel>

      {visit.versions.length > 0 && (writing || visit.versions.length > 1) ? (
        <Panel title="Versions already sent" isRegion>
          <RecordRows
            label="Versions already sent"
            rows={visit.versions
              .filter((version) => writing || version.versionNo !== report?.versionNo)
              .map((version) => ({
                id: version.id,
                title: `Version ${version.versionNo}`,
                detail: (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <StatusBadge status={`report.${version.status}`} />
                      <Text type="supporting" color="secondary">
                        {formatDate(version.submittedAt)}
                      </Text>
                    </HStack>
                    <Text>{version.workPerformed}</Text>
                    {version.review?.reason ? (
                      <Text type="supporting" color="secondary">
                        Answer from the office: {version.review.reason}
                      </Text>
                    ) : null}
                  </VStack>
                ),
              }))}
          />
        </Panel>
      ) : null}
    </Page>
  );
}
