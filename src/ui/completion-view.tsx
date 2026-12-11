import { ActionDialog } from "./action-dialog";
import type { ReactNode } from "react";
import { approveCompletionAction, returnCompletionAction, submitCompletionAction } from "@/app/completion-actions";
import type { Area } from "@/domain/areas";
import type { getProjectCompletion } from "@/modules/completions";
import { getTranslator } from "@/i18n/server";
import type { TranslationKey } from "@/i18n/dictionaries";
import { CompletionForm, EvidencePhoto, ReturnCompletionForm } from "./completion-forms";
import { Banner, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { ButtonForm } from "./fields";
import { formatDate, formatDateTime } from "./format";
import { Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";

type View = Awaited<ReturnType<typeof getProjectCompletion>>;
type Submission = View["submissions"][number];

const decision = (value: string) => `cv.decision.${value}` as TranslationKey;

async function SubmissionPanel({ submission }: { submission: Submission }) {
  const { locale, t } = await getTranslator();
  const { review } = submission;
  return (
    <Panel title={t("cv.submissionNo", { n: submission.submissionNo })} isRegion>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <StatusBadge status={`completion.${submission.status}`} />
        {review ? (
          <Text color="secondary">
            {t("cv.decidedBy", { decision: t(decision(review.decision)), name: review.reviewerName, date: formatDateTime(review.at, locale) })}
          </Text>
        ) : null}
      </HStack>
      {review?.reason ? (
        <Banner
          status={review.decision === "approved" ? "info" : "warning"}
          title={review.decision === "approved" ? t("cv.reviewerComment") : t("cv.reviewerReason")}
          description={review.reason}
        />
      ) : null}

      <MetadataList columns={2}>
        <MetadataListItem label={t("cv.submittedBy")}>{submission.submittedByName}</MetadataListItem>
        <MetadataListItem label={t("cv.submittedOn")}>{formatDateTime(submission.submittedAt, locale)}</MetadataListItem>
        <MetadataListItem label={t("cmp.date")}>{formatDate(submission.completionDate, locale)}</MetadataListItem>
        <MetadataListItem label={t("cv.requiredPhotos")}>{submission.requiredCategories.join(", ") || t("common.none")}</MetadataListItem>
      </MetadataList>
      <VStack gap={1}>
        <Text weight="semibold">{t("cmp.description")}</Text>
        <Text textWrap="pretty">{submission.description}</Text>
      </VStack>
      <VStack gap={1}>
        <Text weight="semibold">{t("cmp.observations")}</Text>
        <Text textWrap="pretty">{submission.technicalObservations}</Text>
      </VStack>

      <VStack gap={2}>
        <Text weight="semibold">{t("cv.photosCount", { count: submission.photos.length })}</Text>
        <Grid columns={{ minWidth: 140, repeat: "fill" }} gap={4} align="start">
          {submission.photos.map((photo) => (
            <EvidencePhoto
              key={photo.id}
              href={`/api/files/${photo.fileId}`}
              name={photo.name}
              detail={[photo.categoryLabel, photo.elevatorReference, photo.caption].filter(Boolean).join(", ")}
            />
          ))}
        </Grid>
      </VStack>
      {submission.documents.length > 0 ? (
        <VStack gap={1}>
          <Text weight="semibold">{t("cmp.documents")}</Text>
          {submission.documents.map((document) => (
            <Link key={document.fileId} href={`/api/files/${document.fileId}`} isExternalLink>
              {document.title}
            </Link>
          ))}
        </VStack>
      ) : null}
    </Panel>
  );
}

// The final completion of one project, the same in the administration and the
// field area. What the viewer may do (submit, review) is decided by the
// completions module, not by the area.
export async function CompletionView({ view, area, children }: { view: View; area: Area; children?: ReactNode }) {
  const { t } = await getTranslator();
  const { project, submissions } = view;
  const [latest] = submissions;
  const pending = submissions.find((submission) => submission.status === "pending_review");
  const open = project.status !== "pending_final_approval" && project.status !== "completed";
  const canFill = view.canSubmit && view.blockers.length === 0;
  // A returned submission is the starting point of the next one.
  const previous = latest && latest.status !== "approved" && latest.status !== "pending_review" ? latest : undefined;

  return (
    <Page
      title={t("cv.title")}
      crumbs={[
        { label: t("nav.projects"), href: `/${area}/projects` },
        { label: project.name, href: `/${area}/projects/${project.id}` },
      ]}
      meta={
        <>
          <StatusBadge status={project.status} />
          <Text color="secondary" className="font-condensed tabular-nums">
            {project.reference}
          </Text>
        </>
      }>

      {view.canSubmit && open && view.blockers.length > 0 ? (
        <Panel title={t("cv.beforeSubmit")}>
          <Text>{view.blockers[0]}</Text>
          {view.openRequiredTasks.map((task) => (
            <Link key={task.id} href={`/${area}/tasks/${task.id}`}>
              {task.title}
            </Link>
          ))}
        </Panel>
      ) : null}

      {canFill ? (
        <Panel title={previous ? t("cv.submitAgain", { n: previous.submissionNo + 1 }) : t("cmp.submit")}>
          {previous?.review?.reason ? (
            <Banner
              status="warning"
              title={t("cv.returned", { n: previous.submissionNo, decision: t(decision(previous.review.decision)) })}
              description={previous.review.reason}
            />
          ) : null}
          <CompletionForm
            action={submitCompletionAction.bind(null, project.id, previous?.id ?? null)}
            categories={view.categories}
            elevators={view.elevators}
            today={new Date().toISOString().slice(0, 10)}
            previous={
              previous && {
                submissionNo: previous.submissionNo,
                photoCount: previous.photos.length,
                description: previous.description,
                technicalObservations: previous.technicalObservations,
              }
            }
          />
        </Panel>
      ) : null}

      {pending?.canReview ? (
        <Panel title={t("cv.yourDecision")}>
          <Text color="secondary">{t("cv.decisionNote")}</Text>
          <ButtonForm
            action={approveCompletionAction.bind(null, project.id, pending.id)}
            label={t("cv.approve")}
            variant="primary"
            size="lg"
          />
          <HStack>
            <ActionDialog
              label={t("cmp.returnButton")}
              description={t("cv.returnDesc")}>
              <ReturnCompletionForm action={returnCompletionAction.bind(null, project.id, pending.id)} />
            </ActionDialog>
          </HStack>
        </Panel>
      ) : null}

      {submissions.length === 0 && !view.canSubmit ? (
        <Text color="secondary">{t("cv.none")}</Text>
      ) : null}
      {pending && !pending.canReview ? (
        <Banner status="info" title={t("cv.waiting")} description={t("cv.waitingDesc")} />
      ) : null}

      {submissions.map((submission) => (
        <SubmissionPanel key={submission.id} submission={submission} />
      ))}
      {children}
    </Page>
  );
}
