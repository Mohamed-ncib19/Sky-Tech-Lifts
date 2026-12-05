import { ActionDialog } from "./action-dialog";
import type { ReactNode } from "react";
import { approveCompletionAction, returnCompletionAction, submitCompletionAction } from "@/app/completion-actions";
import type { Area } from "@/domain/areas";
import type { getProjectCompletion } from "@/modules/completions";
import { CompletionForm, EvidencePhoto, ReturnCompletionForm } from "./completion-forms";
import { Banner, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { ButtonForm } from "./fields";
import { formatDate } from "./format";
import { Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";

type View = Awaited<ReturnType<typeof getProjectCompletion>>;
type Submission = View["submissions"][number];

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const DECISION_LABEL: Record<string, string> = {
  approved: "Approved",
  rejected: "Rejected",
  more_photos_requested: "More photos requested",
  corrections_requested: "Corrections requested",
};

function SubmissionPanel({ submission }: { submission: Submission }) {
  const { review } = submission;
  return (
    <Panel title={`Submission no. ${submission.submissionNo}`} isRegion>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <StatusBadge status={`completion.${submission.status}`} />
        {review ? (
          <Text color="secondary">
            {DECISION_LABEL[review.decision]} by {review.reviewerName} on {dateTime.format(review.at)}
          </Text>
        ) : null}
      </HStack>
      {review?.reason ? (
        <Banner
          status={review.decision === "approved" ? "info" : "warning"}
          title={review.decision === "approved" ? "Reviewer's comment" : "Reason given by the reviewer"}
          description={review.reason}
        />
      ) : null}

      <MetadataList columns={2}>
        <MetadataListItem label="Submitted by">{submission.submittedByName}</MetadataListItem>
        <MetadataListItem label="Submitted on">{dateTime.format(submission.submittedAt)}</MetadataListItem>
        <MetadataListItem label="Completion date">{formatDate(submission.completionDate)}</MetadataListItem>
        <MetadataListItem label="Required photos">{submission.requiredCategories.join(", ") || "None"}</MetadataListItem>
      </MetadataList>
      <VStack gap={1}>
        <Text weight="semibold">Completion description</Text>
        <Text textWrap="pretty">{submission.description}</Text>
      </VStack>
      <VStack gap={1}>
        <Text weight="semibold">Technical observations</Text>
        <Text textWrap="pretty">{submission.technicalObservations}</Text>
      </VStack>

      <VStack gap={2}>
        <Text weight="semibold">Photos ({submission.photos.length})</Text>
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
          <Text weight="semibold">Supporting documents</Text>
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
export function CompletionView({ view, area, children }: { view: View; area: Area; children?: ReactNode }) {
  const { project, submissions } = view;
  const [latest] = submissions;
  const pending = submissions.find((submission) => submission.status === "pending_review");
  const open = project.status !== "pending_final_approval" && project.status !== "completed";
  const canFill = view.canSubmit && view.blockers.length === 0;
  // A returned submission is the starting point of the next one.
  const previous = latest && latest.status !== "approved" && latest.status !== "pending_review" ? latest : undefined;

  return (
    <Page
      title="Final completion"
      crumbs={[
        { label: "Projects", href: `/${area}/projects` },
        { label: project.name, href: `/${area}/projects/${project.id}` },
      ]}>
      <HStack gap={3} vAlign="center" wrap="wrap" role="group" aria-label="Project status">
        <Text weight="semibold">{project.reference}</Text>
        <StatusBadge status={project.status} />
      </HStack>

      {view.canSubmit && open && view.blockers.length > 0 ? (
        <Panel title="Before you can submit">
          <Text>{view.blockers[0]}</Text>
          {view.openRequiredTasks.map((task) => (
            <Link key={task.id} href={`/${area}/tasks/${task.id}`}>
              {task.title}
            </Link>
          ))}
        </Panel>
      ) : null}

      {canFill ? (
        <Panel title={previous ? `Submit again (submission no. ${previous.submissionNo + 1})` : "Submit final completion"}>
          {previous?.review?.reason ? (
            <Banner
              status="warning"
              title={`Submission no. ${previous.submissionNo} was returned: ${DECISION_LABEL[previous.review.decision]}`}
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
        <Panel title="Your decision">
          <Text color="secondary">
            Approving completes the project and puts the elevators being installed into service. Any other decision returns
            the project to the chief with your reason.
          </Text>
          <ButtonForm
            action={approveCompletionAction.bind(null, project.id, pending.id)}
            label="Approve completion"
            variant="primary"
            size="lg"
          />
          <HStack>
            <ActionDialog
              label="Return to the chief"
              description="Say what is missing or wrong. The project goes back to active and the chief submits again.">
              <ReturnCompletionForm action={returnCompletionAction.bind(null, project.id, pending.id)} />
            </ActionDialog>
          </HStack>
        </Panel>
      ) : null}

      {submissions.length === 0 && !view.canSubmit ? (
        <Text color="secondary">
          No final completion has been submitted yet. The chief of the project submits it with photos when the installation
          is finished.
        </Text>
      ) : null}
      {pending && !pending.canReview ? (
        <Banner status="info" title="Waiting for an administrator's decision" description="You are notified as soon as it is reviewed." />
      ) : null}

      {submissions.map((submission) => (
        <SubmissionPanel key={submission.id} submission={submission} />
      ))}
      {children}
    </Page>
  );
}
