import { type PhotoPhase, type ReportOutcome } from "@/domain/maintenance-report";
import { labelFor } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { EvidencePhoto } from "./completion-forms";
import { HStack, Link, MetadataList, MetadataListItem, VStack } from "./ds";
import { formatDate } from "./format";

export type ReportPart = { name: string; number?: string | null; quantity: number; unit: string | null };
export type ReportPhoto = { fileId: string; name: string; mimeType: string; phase: PhotoPhase; caption: string | null };

type T = Awaited<ReturnType<typeof getTranslator>>["t"];

// "2 piece of Door belt (DB-220)".
export const partText = (part: ReportPart, t: T) =>
  t("rv.part", { quantity: `${part.quantity}${part.unit ? ` ${part.unit}` : ""}`, name: part.name }) + (part.number ? ` (${part.number})` : "");

// One version of a visit report, read-only. The technical findings are shown
// only when they are given: a client's view leaves them out.
export async function ReportBody({
  label,
  report,
}: {
  // Names the group of photographs, for example "Report INT-2026-0001".
  label: string;
  report: {
    workPerformed: string | null;
    technicalFindings?: string | null;
    recommendations: string | null;
    outcome: ReportOutcome | null;
    parts: ReportPart[];
    photos: ReportPhoto[];
    // The client's signature at the end of the visit, when one was taken.
    signature?: { name: string; fileId: string; at: Date } | null;
  };
}) {
  const { locale, t } = await getTranslator();
  const phase = (value: PhotoPhase) => labelFor("photoPhase", value, locale);
  const none = t("common.none");
  return (
    <VStack gap={4}>
      <MetadataList>
        <MetadataListItem label={t("rv.result")}>{report.outcome ? labelFor("outcome", report.outcome, locale) : t("rv.notChosen")}</MetadataListItem>
        <MetadataListItem label={t("rf.work")}>{report.workPerformed ?? t("rv.notWritten")}</MetadataListItem>
        {report.technicalFindings !== undefined ? (
          <MetadataListItem label={t("rf.findings")}>{report.technicalFindings ?? none}</MetadataListItem>
        ) : null}
        <MetadataListItem label={t("rf.recommendations")}>{report.recommendations ?? none}</MetadataListItem>
        <MetadataListItem label={t("rv.parts")}>{report.parts.length === 0 ? none : report.parts.map((part) => partText(part, t)).join("; ")}</MetadataListItem>
        {report.signature !== undefined ? (
          <MetadataListItem label={t("sign.title")}>
            {report.signature ? t("sign.signedBy", { name: report.signature.name, date: formatDate(report.signature.at, locale) }) : t("sign.notSigned")}
          </MetadataListItem>
        ) : null}
      </MetadataList>
      {report.signature ? (
        <EvidencePhoto href={`/api/files/${report.signature.fileId}`} name={report.signature.name} detail={t("sign.title")} />
      ) : null}
      {report.photos.length > 0 ? (
        <HStack gap={4} wrap="wrap" vAlign="start" role="group" aria-label={t("rv.photosOf", { label })}>
          {report.photos.map((photo) =>
            photo.mimeType.startsWith("image/") ? (
              <EvidencePhoto
                key={photo.fileId}
                href={`/api/files/${photo.fileId}`}
                name={photo.name}
                detail={photo.caption ? `${phase(photo.phase)}: ${photo.caption}` : phase(photo.phase)}
              />
            ) : (
              <Link key={photo.fileId} href={`/api/files/${photo.fileId}`} isExternalLink>
                {photo.name}
              </Link>
            ),
          )}
        </HStack>
      ) : null}
    </VStack>
  );
}
