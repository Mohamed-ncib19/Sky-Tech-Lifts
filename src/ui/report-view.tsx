import { PHOTO_PHASES, REPORT_OUTCOMES, type PhotoPhase, type ReportOutcome } from "@/domain/maintenance-report";
import { EvidencePhoto } from "./completion-forms";
import { HStack, Link, MetadataList, MetadataListItem, VStack } from "./ds";

export type ReportPart = { name: string; number?: string | null; quantity: number; unit: string | null };
export type ReportPhoto = { fileId: string; name: string; mimeType: string; phase: PhotoPhase; caption: string | null };

// "2 piece of Door belt (DB-220)".
export const partText = (part: ReportPart) =>
  `${part.quantity}${part.unit ? ` ${part.unit}` : ""} of ${part.name}${part.number ? ` (${part.number})` : ""}`;

// One version of a visit report, read-only. The technical findings are shown
// only when they are given: a client's view leaves them out.
export function ReportBody({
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
  };
}) {
  return (
    <VStack gap={4}>
      <MetadataList>
        <MetadataListItem label="Result">{report.outcome ? REPORT_OUTCOMES[report.outcome] : "Not chosen yet"}</MetadataListItem>
        <MetadataListItem label="Work performed">{report.workPerformed ?? "Not written yet"}</MetadataListItem>
        {report.technicalFindings !== undefined ? (
          <MetadataListItem label="Technical findings">{report.technicalFindings ?? "None"}</MetadataListItem>
        ) : null}
        <MetadataListItem label="Recommendations">{report.recommendations ?? "None"}</MetadataListItem>
        <MetadataListItem label="Parts used">{report.parts.length === 0 ? "None" : report.parts.map(partText).join("; ")}</MetadataListItem>
      </MetadataList>
      {report.photos.length > 0 ? (
        <HStack gap={4} wrap="wrap" vAlign="start" role="group" aria-label={`${label} photographs`}>
          {report.photos.map((photo) =>
            photo.mimeType.startsWith("image/") ? (
              <EvidencePhoto
                key={photo.fileId}
                href={`/api/files/${photo.fileId}`}
                name={photo.name}
                detail={photo.caption ? `${PHOTO_PHASES[photo.phase]}: ${photo.caption}` : PHOTO_PHASES[photo.phase]}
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
