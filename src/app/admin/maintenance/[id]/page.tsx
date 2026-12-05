import type { Metadata } from "next";
import { approveRequestAction, addRequestNoteAction, askClientAction, rejectRequestAction } from "@/app/maintenance-actions";
import { requireArea } from "@/modules/identity/session";
import { getMaintenanceRequest } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { Banner, HStack, Text, VStack } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { Panel } from "@/ui/kpi";
import { MessageRows, RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { ReasonForm } from "@/ui/task-forms";
import { orNotFound } from "../../form-helpers";

export const metadata: Metadata = { title: "Maintenance request" };

// One request for the administration (MRQ-03..06, MRQ-10): what was asked,
// the one decision to take, and notes the client never sees.
export default async function MaintenanceRequestPage({ params }: PageProps<"/admin/maintenance/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const request = await orNotFound(getMaintenanceRequest(session.ctx, id));
  const decides = can(session.ctx, "maintenance.request.review");
  const waitsForClient = request.status === "info_requested";
  const open = request.status === "pending_admin_review" || waitsForClient;

  return (
    <Page title={request.reference} crumbs={[{ label: "Maintenance", href: "/admin/maintenance" }]}>
      <RequestView
        request={request}
        status={`request.${request.status}`}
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
        {request.status === "approved" ? (
          <Banner status="success" title="Approved" description="The client has been told. No appointment is confirmed yet." />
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
      </RequestView>
    </Page>
  );
}
