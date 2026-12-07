import type { Metadata } from "next";
import {
  addRequestNoteAction,
  approveReportAction,
  approveRequestAction,
  askClientAction,
  assignVisitAction,
  confirmAppointmentAction,
  followUpAction,
  rejectRequestAction,
  rescheduleVisitAction,
  returnReportAction,
} from "@/app/maintenance-actions";
import { INTERVENTION_PRIORITIES, type InterventionPriority } from "@/domain/maintenance-intervention";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest, listMaintenanceAssignees } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { Banner, Button, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { FollowUpForm } from "@/ui/report-forms";
import { ReportBody } from "@/ui/report-view";
import { MessageRows, RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { ReasonForm } from "@/ui/task-forms";
import { AppointmentForm, AssignVisitForm, RescheduleForm } from "@/ui/visit-forms";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Maintenance request" };

const iso = (date: Date) => date.toISOString().slice(0, 10);

// One request for the administration (MRQ-03..13): lifecycle floor indicator,
// what was asked, the next step, the visit, and internal notes.
export default async function MaintenanceRequestPage({ params }: PageProps<"/admin/maintenance/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));
  const when = (date: Date, time: string | null) =>
    time ? `${formatDate(date, locale)} ${t("portal.atTime", { time })}` : formatDate(date, locale);
  const decides = can(session.ctx, "maintenance.request.review");
  const schedules = can(session.ctx, "maintenance.schedule");
  const assigns = can(session.ctx, "maintenance.assign");
  const validates = can(session.ctx, "maintenance.report.review");
  const toValidate = request.visits.find((entry) => entry.status === "pending_admin_validation");
  const reported = request.visits.filter((entry) => entry.reports.length > 0);
  const waitsForClient = request.status === "info_requested";
  const open = request.status === "pending_admin_review" || waitsForClient;
  const visit = request.visit;
  const notStarted = visit?.status === "scheduled" || visit?.status === "assigned";
  const people = assigns
    ? (await listMaintenanceAssignees(session.ctx)).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName }))
    : [];
  const today = iso(new Date());

  const lifecycleStep =
    request.status === "closed" || visit?.status === "completed"
      ? 4
      : visit && ["in_progress", "pending_admin_validation", "correction_requested"].includes(visit.status)
        ? 3
        : visit
          ? 2
          : request.status === "approved"
            ? 1
            : 0;
  const lifecycleSteps = [
    { key: "submitted", label: t("stepper.request.submitted") },
    { key: "reviewed", label: t("stepper.request.reviewed") },
    { key: "scheduled", label: t("stepper.request.scheduled") },
    { key: "in_progress", label: t("stepper.request.inProgress") },
    { key: "closed", label: t("stepper.request.closed") },
  ];

  const assignDialog = visit ? (
    <ActionDialog
      label={visit.assigneeId ? "Give to someone else" : "Assign the visit"}
      title={visit.assigneeId ? "Give the visit to someone else" : "Assign the visit"}
      description={`${visit.reference}, ${when(visit.scheduledDate, visit.scheduledTime)}. The person is notified at once.`}
      variant={visit.assigneeId ? "secondary" : "primary"}
      size={visit.assigneeId ? "md" : "lg"}>
      <AssignVisitForm
        action={assignVisitAction.bind(null, request.id, visit.id)}
        people={people.filter((person) => person.value !== visit.assigneeId)}
        button={visit.assigneeId ? "Reassign" : "Assign"}
      />
    </ActionDialog>
  ) : null;

  const moveDialog = visit ? (
    <ActionDialog
      label="Move the appointment"
      title="Move the appointment"
      description="The earlier date stays in the history. The client and the assigned person are told."
      variant="secondary">
      <RescheduleForm action={rescheduleVisitAction.bind(null, request.id, visit.id)} today={today} date={iso(visit.scheduledDate)} time={visit.scheduledTime} />
    </ActionDialog>
  ) : null;

  return (
    <Page
      title={request.reference}
      crumbs={[{ label: t("pages.maintenance.title"), href: "/admin/maintenance" }]}
      actions={<Button label={locale === "fr" ? "Historique ascenseur" : "Elevator history"} href={`/admin/elevators/${request.elevatorId}`} variant="secondary" />}>
      {request.status !== "rejected" && request.status !== "cancelled" ? (
        <FloorIndicator label={t("stepper.request.label")} steps={lifecycleSteps} activeStep={lifecycleStep} />
      ) : null}
      <RequestView
        request={{ ...request, appointment: visit ? { date: visit.scheduledDate, time: visit.scheduledTime } : null }}
        status={visit ? `visit.${visit.status}` : `request.${request.status}`}
        showCustomer
        aside={
          decides ? (
            <Panel
              title="Internal notes"
              isRegion
              actions={
                <ActionDialog label="Add a note" title="Add an internal note" description="Only colleagues read it. The client never does." variant="secondary" icon="add">
                  <ReasonForm action={addRequestNoteAction.bind(null, request.id)} label="Note" button="Save note" />
                </ActionDialog>
              }>
              {request.internalNotes.length === 0 ? (
                <Text color="secondary">No note yet. Notes are never shown to the client.</Text>
              ) : (
                <MessageRows label="Internal notes" messages={request.internalNotes} />
              )}
            </Panel>
          ) : null
        }>
        {waitsForClient ? (
          <Banner status="warning" title="Waiting for the client's answer" description="You can still approve or reject without it." />
        ) : null}
        {request.status === "rejected" ? (
          <Banner status="error" title="Rejected" description={request.rejectionReason ?? undefined} />
        ) : null}
        {request.status === "closed" ? (
          <Banner status="success" title="Completed and closed" description="The report was approved and the client has been told." />
        ) : null}

        {toValidate && validates ? (
          <Panel title="Next step" isRegion>
            <VStack gap={3}>
              <Text color="secondary">
                The report of {toValidate.reference} waits for validation. Read it below, then decide. Approving completes the visit and tells the
                client.
              </Text>
              <ButtonForm action={approveReportAction.bind(null, request.id, toValidate.id)} label="Approve report" variant="primary" size="lg" />
            </VStack>
            <HStack gap={2} wrap="wrap">
              <ActionDialog
                label="Return the report"
                title="Return the report"
                description="The person who did the work corrects it and sends a new version. This version stays on record."
                variant="secondary">
                <ReasonForm
                  action={returnReportAction.bind(null, request.id, toValidate.id, "reject")}
                  label="Reason, shown to the person who did the work"
                  button="Return report"
                  variant="destructive"
                />
              </ActionDialog>
              <ActionDialog
                label="Ask about the report"
                title="Ask about the report"
                description="The report goes back with your question. The answer comes as a new version."
                variant="secondary">
                <ReasonForm action={returnReportAction.bind(null, request.id, toValidate.id, "request_info")} label="Question" button="Send question" />
              </ActionDialog>
              <ActionDialog
                label="Approve and plan a follow-up"
                title="Approve and plan a follow-up visit"
                description="This visit is completed. A new visit, linked to it, is planned; the request stays open until that one is validated."
                variant="secondary">
                <FollowUpForm action={followUpAction.bind(null, request.id, toValidate.id)} today={today} />
              </ActionDialog>
            </HStack>
          </Panel>
        ) : null}

        {open && decides ? (
          <Panel title="Next step" isRegion>
            <VStack gap={3}>
              <Text color="secondary">Approve to accept the request. The client is told at once; the appointment is set afterwards.</Text>
              <ButtonForm action={approveRequestAction.bind(null, request.id)} label="Approve request" variant="primary" size="lg" />
            </VStack>
            <HStack gap={2} wrap="wrap">
              {waitsForClient ? null : (
                <ActionDialog
                  label="Ask the client a question"
                  title="Ask the client a question"
                  description="The request waits until the client answers. They are notified at once."
                  variant="secondary">
                  <ReasonForm action={askClientAction.bind(null, request.id)} label="Question for the client" button="Send question" />
                </ActionDialog>
              )}
              <ActionDialog
                label="Reject"
                title="Reject this request"
                description="The client reads the reason exactly as you write it."
                variant="secondary">
                <ReasonForm
                  action={rejectRequestAction.bind(null, request.id)}
                  label="Reason, shown to the client"
                  button="Reject request"
                  variant="destructive"
                />
              </ActionDialog>
            </HStack>
          </Panel>
        ) : null}

        {request.status === "approved" && !visit ? (
          <Panel title="Next step" isRegion>
            <Text color="secondary">
              Approved. Set the appointment: the client asked for {when(request.preferredDate, request.preferredTime)}, and you decide the date.
            </Text>
            {schedules ? (
              <HStack gap={2} wrap="wrap">
                <ActionDialog
                  label="Set the appointment"
                  title="Set the appointment"
                  description={`The client asked for ${when(request.preferredDate, request.preferredTime)}. They are told the date you confirm.`}
                  variant="primary"
                  size="lg">
                  <AppointmentForm
                    action={confirmAppointmentAction.bind(null, request.id)}
                    people={people}
                    today={today}
                    preferredDate={iso(request.preferredDate)}
                    preferredTime={request.preferredTime}
                  />
                </ActionDialog>
              </HStack>
            ) : null}
          </Panel>
        ) : null}

        {visit ? (
          <Panel
            title={`Visit ${visit.reference}`}
            isRegion
            regionLabel="Visit"
            actions={
              notStarted ? (
                <HStack gap={2} wrap="wrap">
                  {assigns && visit.assigneeId ? assignDialog : null}
                  {schedules ? moveDialog : null}
                </HStack>
              ) : null
            }>
            {!visit.assigneeId && notStarted ? (
              <VStack gap={3}>
                <Text color="secondary">The appointment is confirmed. Nobody carries out the visit yet.</Text>
                {assigns ? <HStack gap={2}>{assignDialog}</HStack> : null}
              </VStack>
            ) : null}
            <MetadataList>
              <MetadataListItem label="Appointment">{when(visit.scheduledDate, visit.scheduledTime)}</MetadataListItem>
              {request.plannedByCompany ? null : (
                <MetadataListItem label="Client asked for">{when(request.preferredDate, request.preferredTime)}</MetadataListItem>
              )}
              <MetadataListItem label="Carried out by">{visit.assigneeName ?? "Nobody yet"}</MetadataListItem>
              <MetadataListItem label="Priority">{INTERVENTION_PRIORITIES[visit.priority as InterventionPriority] ?? visit.priority}</MetadataListItem>
              <MetadataListItem label="Instructions">{visit.instructions ?? "None"}</MetadataListItem>
              <MetadataListItem label="Internal notes">{visit.internalNotes ?? "None"}</MetadataListItem>
            </MetadataList>
            {request.assignments.length > 1 ? (
              <RecordRows
                label="Assignment history"
                rows={request.assignments.map((row) => ({
                  id: row.id,
                  title: `${row.visitReference}: ${row.assigneeName ?? "Unknown"}`,
                  detail: (
                    <Text type="supporting" color="secondary">
                      {[
                        `Assigned by ${row.assignedByName ?? "a colleague"} on ${formatDate(row.assignedAt)}`,
                        row.endedAt ? `until ${formatDate(row.endedAt)}` : "current",
                      ].join(", ")}
                    </Text>
                  ),
                }))}
              />
            ) : null}
            {request.schedule.length > 1 ? (
              <RecordRows
                label="Schedule history"
                rows={request.schedule.map((change) => ({
                  id: change.id,
                  title:
                    change.type === "rescheduled" && change.previousDate
                      ? `Moved from ${when(change.previousDate, change.previousTime)} to ${when(change.newDate, change.newTime)}`
                      : `Confirmed for ${when(change.newDate, change.newTime)}`,
                  detail: (
                    <Text type="supporting" color="secondary">
                      {[change.reason, change.actorName, formatDate(change.at)].filter(Boolean).join(". ")}
                    </Text>
                  ),
                }))}
              />
            ) : null}
          </Panel>
        ) : null}

        {reported.map((entry) => {
          const latest = entry.reports[entry.reports.length - 1];
          const earlier = entry.reports.slice(0, -1);
          return (
            <Panel key={entry.id} title={`Report of ${entry.reference}`} isRegion regionLabel={`Report ${entry.reference}`}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <StatusBadge status={`report.${latest.status}`} />
                <Text type="supporting" color="secondary">
                  {[
                    `Version ${latest.versionNo}`,
                    latest.submittedByName ? `sent by ${latest.submittedByName}` : null,
                    formatDate(latest.submittedAt),
                    entry.followUpOf ? `follow-up of ${entry.followUpOf}` : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Text>
              </HStack>
              <ReportBody label={`Report ${entry.reference}`} report={latest} />
              {latest.review ? (
                <Text type="supporting" color="secondary">
                  {[
                    `Decided by ${latest.review.reviewerName ?? "a colleague"} on ${formatDate(latest.review.at)}`,
                    latest.review.reason,
                    latest.review.followUpReference ? `Follow-up visit: ${latest.review.followUpReference}` : null,
                  ]
                    .filter(Boolean)
                    .join(". ")}
                </Text>
              ) : null}
              {earlier.length > 0 ? (
                <RecordRows
                  label={`Earlier versions of ${entry.reference}`}
                  rows={earlier.map((version) => ({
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
                            {version.review.reviewerName ?? "A colleague"}: {version.review.reason}
                          </Text>
                        ) : null}
                      </VStack>
                    ),
                    end: (
                      <ActionDialog label={`Open version ${version.versionNo}`} title={`${entry.reference}, version ${version.versionNo}`} variant="ghost">
                        <ReportBody label={`Version ${version.versionNo} of ${entry.reference}`} report={version} />
                      </ActionDialog>
                    ),
                  }))}
                />
              ) : null}
            </Panel>
          );
        })}

        {request.contracts.length > 0 ? (
          <Panel title="Maintenance contracts of this elevator" isRegion regionLabel="Maintenance contracts">
            <RecordRows
              label="Maintenance contracts"
              rows={request.contracts.map((contract) => ({
                id: contract.id,
                href: `/admin/contracts/${contract.id}`,
                title: contract.reference,
                detail: (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusBadge status={`contract.${contract.state}`} />
                    <Text type="supporting" color="secondary">
                      {formatDate(contract.startDate)} to {contract.endDate ? formatDate(contract.endDate) : "no end"}
                    </Text>
                  </HStack>
                ),
              }))}
            />
          </Panel>
        ) : null}
      </RequestView>
    </Page>
  );
}
