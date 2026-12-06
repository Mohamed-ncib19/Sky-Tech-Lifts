import type { Metadata } from "next";
import {
  addRequestNoteAction,
  approveRequestAction,
  askClientAction,
  assignVisitAction,
  confirmAppointmentAction,
  rejectRequestAction,
  rescheduleVisitAction,
} from "@/app/maintenance-actions";
import { INTERVENTION_PRIORITIES, type InterventionPriority } from "@/domain/maintenance-intervention";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest, listMaintenanceAssignees } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { Banner, HStack, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { MessageRows, RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { ReasonForm } from "@/ui/task-forms";
import { AppointmentForm, AssignVisitForm, RescheduleForm } from "@/ui/visit-forms";
import { RecordRows } from "@/ui/work-lists";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Maintenance request" };

const iso = (date: Date) => date.toISOString().slice(0, 10);
const when = (date: Date, time: string | null) => (time ? `${formatDate(date)} at ${time}` : formatDate(date));

// One request for the administration (MRQ-03..13): what was asked, the one
// step that moves it forward (decide, set the appointment, assign), the visit
// with both dates side by side, and notes the client never sees.
export default async function MaintenanceRequestPage({ params }: PageProps<"/admin/maintenance/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));
  const decides = can(session.ctx, "maintenance.request.review");
  const schedules = can(session.ctx, "maintenance.schedule");
  const assigns = can(session.ctx, "maintenance.assign");
  const waitsForClient = request.status === "info_requested";
  const open = request.status === "pending_admin_review" || waitsForClient;
  const visit = request.visit;
  const notStarted = visit?.status === "scheduled" || visit?.status === "assigned";
  const people = assigns ? (await listMaintenanceAssignees(session.ctx)).map((p) => ({ value: p.id, label: p.jobTitle ? `${p.fullName}, ${p.jobTitle}` : p.fullName })) : [];
  const today = iso(new Date());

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
    <Page title={request.reference} crumbs={[{ label: "Maintenance", href: "/admin/maintenance" }]}>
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
              <MetadataListItem label="Client asked for">{when(request.preferredDate, request.preferredTime)}</MetadataListItem>
              <MetadataListItem label="Carried out by">{visit.assigneeName ?? "Nobody yet"}</MetadataListItem>
              <MetadataListItem label="Priority">{INTERVENTION_PRIORITIES[visit.priority as InterventionPriority] ?? visit.priority}</MetadataListItem>
              <MetadataListItem label="Instructions">{visit.instructions ?? "None"}</MetadataListItem>
              <MetadataListItem label="Internal notes">{visit.internalNotes ?? "None"}</MetadataListItem>
            </MetadataList>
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
      </RequestView>
    </Page>
  );
}
