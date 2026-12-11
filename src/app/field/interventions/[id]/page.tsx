import {
  addPartAction,
  addVisitPhotosAction,
  clearSignatureAction,
  removePartAction,
  removeVisitPhotoAction,
  reportAction,
  signVisitAction,
  startVisitAction,
} from "@/app/maintenance-actions";
import { categoryLabel, labelFor, priorityLabel, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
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
import { SignaturePad } from "@/ui/signature-pad";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../../admin/form-helpers";

export const generateMetadata = pageTitle("meta.visit");

// One maintenance visit as the person who carries it out sees it (MEX-01..05),
// on a phone first: the one step that comes next (start, write and send the
// report), then when and where, what to do, and what the client reported.
export default async function FieldInterventionPage({ params }: PageProps<"/field/interventions/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("field"), getTranslator()]);
  const { id } = await params;
  const visit = await orNotFound(getMyIntervention(session.ctx, id));
  const date = (value: Date | null) => formatDate(value, locale);
  const when = visit.scheduledTime ? t("ui.dateAtTime", { date: date(visit.scheduledDate), time: visit.scheduledTime }) : date(visit.scheduledDate);
  const writing = visit.status === "in_progress" || visit.status === "correction_requested";
  const report = visit.report;
  const bound = [visit.requestId, visit.id] as const;
  const none = t("common.notRecorded");
  const reportTitle = report && report.versionNo > 1 ? t("fv.reportVersion", { n: report.versionNo }) : t("fv.report");

  return (
    <Page
      title={visit.reference}
      crumbs={[{ label: t("nav.today"), href: "/field" }]}
      meta={
        <>
          <StatusBadge status={`visit.${visit.status}`} />
          <StatusBadge status={`urgency.${visit.urgency}`} />
          <Text color="secondary">{when}</Text>
        </>
      }>
      {visit.status === "assigned" ? (
        <Panel title={t("common.nextStep")} isRegion>
          <Text color="secondary">{t("fv.startHint")}</Text>
          <ButtonForm action={startVisitAction.bind(null, ...bound)} label={t("fv.start")} variant="primary" size="lg" />
        </Panel>
      ) : null}

      {visit.status === "pending_admin_validation" ? <Banner status="info" title={t("fv.sentTitle")} description={t("fv.sentDesc")} /> : null}
      {visit.status === "completed" ? <Banner status="success" title={t("fv.doneTitle")} description={t("fv.doneDesc")} /> : null}
      {visit.status === "correction_requested" && report?.returned ? (
        <Banner
          status="warning"
          title={report.returned.decision === "info_requested" ? t("fv.question") : t("fv.returned")}
          description={report.returned.reason ?? undefined}
        />
      ) : null}

      {writing && report ? (
        <>
          <Panel
            title={t("rf.photos")}
            isRegion
            actions={
              <ActionDialog label={t("rf.addPhotos")} title={t("rf.addPhotos")} description={t("fv.photosDesc")} variant="secondary" icon="add">
                <VisitPhotosForm action={addVisitPhotosAction.bind(null, ...bound)} />
              </ActionDialog>
            }>
            {visit.photos.length === 0 ? (
              <Text color="secondary">{t("fv.photosEmpty")}</Text>
            ) : (
              <HStack gap={4} wrap="wrap" vAlign="start">
                {visit.photos.map((photo) => (
                  <VStack gap={2} key={photo.id}>
                    <EvidencePhoto href={`/api/files/${photo.fileId}`} name={photo.name} detail={labelFor("photoPhase", photo.phase, locale)} />
                    {photo.frozen ? (
                      <Text type="supporting" color="secondary">
                        {t("fv.frozen")}
                      </Text>
                    ) : (
                      <ButtonForm action={removeVisitPhotoAction.bind(null, ...bound, photo.id)} label={t("fv.remove", { name: photo.name })} />
                    )}
                  </VStack>
                ))}
              </HStack>
            )}
          </Panel>

          <Panel
            title={t("rv.parts")}
            isRegion
            actions={
              <ActionDialog label={t("fv.addPart")} title={t("fv.addPart")} description={t("fv.addPartDesc")} variant="secondary" icon="add">
                <PartForm action={addPartAction.bind(null, ...bound)} />
              </ActionDialog>
            }>
            {report.parts.length === 0 ? (
              <Text color="secondary">{t("fv.partsEmpty")}</Text>
            ) : (
              <RecordRows
                label={t("rv.parts")}
                rows={report.parts.map((part, index) => ({
                  id: `${index}:${part.name}`,
                  title: partText(part, t),
                  end: <ButtonForm action={removePartAction.bind(null, ...bound, index)} label={t("fv.remove", { name: part.name })} />,
                }))}
              />
            )}
          </Panel>

          <Panel
            title={t("sign.title")}
            isRegion
            actions={
              <ActionDialog
                label={report.signature ? t("sign.again") : t("sign.open")}
                title={t("sign.title")}
                description={t("sign.desc")}
                variant={report.signature ? "secondary" : "primary"}
                container="drawer">
                <SignaturePad action={signVisitAction.bind(null, ...bound)} />
              </ActionDialog>
            }>
            {report.signature ? (
              <HStack gap={4} wrap="wrap" vAlign="end">
                <EvidencePhoto
                  href={`/api/files/${report.signature.fileId}`}
                  name={report.signature.name}
                  detail={t("sign.signedAt", { date: formatDate(report.signature.at, locale) })}
                />
                <ButtonForm action={clearSignatureAction.bind(null, ...bound)} label={t("sign.remove")} variant="ghost" />
              </HStack>
            ) : (
              <Text color="secondary">{t("sign.none")}</Text>
            )}
          </Panel>

          <Panel title={reportTitle} isRegion regionLabel={t("fv.report")}>
            <Text color="secondary">{t("fv.reportHint")}</Text>
            <ReportForm key={`${report.versionNo}:${visit.status}`} action={reportAction.bind(null, ...bound)} report={report} draftKey={`report:${visit.id}:${report.versionNo}`} />
          </Panel>
        </>
      ) : null}

      {!writing && report && report.status !== "draft" ? (
        <Panel title={reportTitle} isRegion regionLabel={t("fv.report")}>
          <ReportBody label={t("maint.reportOf", { visit: visit.reference })} report={report} />
        </Panel>
      ) : null}

      <Panel title={t("col.appointment")} isRegion>
        <VStack gap={1}>
          <Text weight="semibold">{when}</Text>
          <Text color="secondary">
            {visit.customerName}, {visit.buildingName}
          </Text>
        </VStack>
        <MetadataList>
          <MetadataListItem label={t("form.address")}>{visit.buildingAddress ?? none}</MetadataListItem>
          <MetadataListItem label={t("rec.siteContact")}>{visit.siteContact ?? none}</MetadataListItem>
          <MetadataListItem label={t("col.elevator")}>
            {[visit.elevatorReference, elevatorTypeLabel(visit.elevatorType, locale), visit.elevatorMake].filter(Boolean).join(", ")}
          </MetadataListItem>
          <MetadataListItem label={t("maint.priority")}>{priorityLabel(visit.priority, locale)}</MetadataListItem>
        </MetadataList>
      </Panel>

      <Panel title={t("fv.whatToDo")} isRegion>
        <Text>{visit.instructions ?? t("fv.noInstructions")}</Text>
        {visit.internalNotes ? (
          <Text type="supporting" color="secondary">
            {t("fv.officeNote", { note: visit.internalNotes })}
          </Text>
        ) : null}
      </Panel>

      <Panel title={t("fv.clientReported")} isRegion>
        <Text>{visit.description}</Text>
        <MetadataList>
          <MetadataListItem label={t("col.request")}>{visit.requestReference}</MetadataListItem>
          <MetadataListItem label={t("maint.category")}>{categoryLabel(visit.category, locale)}</MetadataListItem>
          <MetadataListItem label={t("maint.clientAsked")}>{date(visit.preferredDate)}</MetadataListItem>
        </MetadataList>
        {visit.attachments.length > 0 ? (
          <HStack gap={4} wrap="wrap" vAlign="start">
            {visit.attachments.map((file) =>
              file.mimeType.startsWith("image/") ? (
                <EvidencePhoto key={file.fileId} href={`/api/files/${file.fileId}`} name={file.name} detail={t("fv.clientPhoto")} />
              ) : (
                <Link key={file.fileId} href={`/api/files/${file.fileId}`} isExternalLink>
                  {file.name}
                </Link>
              ),
            )}
          </HStack>
        ) : null}
      </Panel>

      <Panel title={t("fv.history")} isRegion>
        {visit.history.length === 0 ? (
          <Text color="secondary">{t("fv.historyEmpty", { reference: visit.elevatorReference })}</Text>
        ) : (
          <RecordRows
            label={t("fv.history")}
            rows={visit.history.map((entry) => ({
              id: entry.id,
              title: `${date(entry.completedOn)}, ${categoryLabel(entry.category, locale)}`,
              detail: (
                <VStack gap={1}>
                  <Text>{entry.workPerformed}</Text>
                  {entry.technicalFindings ? (
                    <Text type="supporting" color="secondary">
                      {t("fv.findings", { text: entry.technicalFindings })}
                    </Text>
                  ) : null}
                  {entry.recommendations ? (
                    <Text type="supporting" color="secondary">
                      {t("fv.recommended", { text: entry.recommendations })}
                    </Text>
                  ) : null}
                </VStack>
              ),
            }))}
          />
        )}
      </Panel>

      {visit.versions.length > 0 && (writing || visit.versions.length > 1) ? (
        <Panel title={t("fv.versions")} isRegion>
          <RecordRows
            label={t("fv.versions")}
            rows={visit.versions
              .filter((version) => writing || version.versionNo !== report?.versionNo)
              .map((version) => ({
                id: version.id,
                title: t("ui.version", { n: version.versionNo }),
                detail: (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <StatusBadge status={`report.${version.status}`} />
                      <Text type="supporting" color="secondary">
                        {date(version.submittedAt)}
                      </Text>
                    </HStack>
                    <Text>{version.workPerformed}</Text>
                    {version.review?.reason ? (
                      <Text type="supporting" color="secondary">
                        {t("fv.officeAnswer", { text: version.review.reason })}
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
