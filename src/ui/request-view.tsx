import type { ReactNode } from "react";
import { REQUEST_CATEGORIES, type RequestCategory, type RequestUrgency } from "@/domain/maintenance-request";
import { EvidencePhoto } from "./completion-forms";
import { Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { formatDate } from "./format";
import { Panel } from "./kpi";
import { StatusBadge } from "./status-badge";
import { RecordRows } from "./work-lists";

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

// What each step of a request is called on screen.
const EVENT_LABEL: Record<string, string> = {
  request_submitted: "Request submitted",
  inspection_planned: "Visit planned by the company",
  request_approved: "Request approved",
  request_rejected: "Request rejected",
  info_requested: "More information asked",
  client_replied: "Client answered",
  appointment_confirmed: "Appointment confirmed",
  appointment_rescheduled: "Appointment moved",
  intervention_assigned: "Visit assigned",
  intervention_reassigned: "Visit given to someone else",
  intervention_started: "Visit started",
  report_submitted: "Report sent",
  report_returned: "Report returned",
  intervention_completed: "Visit completed",
  follow_up_planned: "Follow-up visit planned",
};

export type RequestMessage = { id: string; body: string; at: Date; authorName: string | null; fromClient: boolean };

export type RequestDetail = {
  reference: string;
  category: RequestCategory;
  urgency: RequestUrgency;
  description: string;
  preferredDate: Date;
  preferredTime: string | null;
  createdAt: Date;
  customerName: string;
  buildingName: string;
  elevatorReference: string;
  elevatorType: string | null;
  submittedByName: string | null;
  // The company planned this visit itself (under a contract): nobody asked for it.
  plannedByCompany?: boolean;
  attachments: { fileId: string; name: string; mimeType: string }[];
  events: { id: string; type: string; at: Date; actorName: string | null; note?: string | null }[];
  // The confirmed appointment, when there is one. A fact of its own next to the preferred date.
  appointment?: { date: Date; time: string | null } | null;
  messages: RequestMessage[];
};

// Questions and answers between the company and the client, oldest first.
// An employee's name is absent on the client's side: "Our team" stands for it.
export function MessageRows({ label, messages }: { label: string; messages: RequestMessage[] }) {
  return (
    <RecordRows
      label={label}
      rows={messages.map((message) => ({
        id: message.id,
        title: <Text>{message.body}</Text>,
        detail: (
          <Text type="supporting" color="secondary">
            {message.authorName ?? (message.fromClient ? "Client" : "Our team")}, {dateTime.format(message.at)}
          </Text>
        ),
      }))}
    />
  );
}

// One maintenance request: its state, what was asked, the files, what happened.
// The same view serves the client and the administration; the status wording
// differs and is passed in.
export function RequestView({
  request,
  status,
  showCustomer,
  aside,
  children,
}: {
  request: RequestDetail;
  // Key of the status in the status badge ("client.…" or "request.…").
  status: string;
  showCustomer?: boolean;
  // Extra blocks under "What happened" (internal notes, for the administration).
  aside?: ReactNode;
  // Messages above the details (confirmation, what happens next).
  children?: ReactNode;
}) {
  const preferred = request.preferredTime
    ? `${formatDate(request.preferredDate)}, around ${request.preferredTime}`
    : formatDate(request.preferredDate);
  const details: [string, string][] = [
    ...(showCustomer ? ([["Client", request.customerName]] as [string, string][]) : []),
    ["Building", request.buildingName],
    ["Elevator", [request.elevatorReference, request.elevatorType].filter(Boolean).join(", ")],
    ["Category", REQUEST_CATEGORIES[request.category]],
    ...(request.plannedByCompany ? [] : ([["Preferred date", preferred]] as [string, string][])),
    ...(request.appointment
      ? ([["Appointment", request.appointment.time ? `${formatDate(request.appointment.date)} at ${request.appointment.time}` : formatDate(request.appointment.date)]] as [string, string][])
      : []),
    [
      request.plannedByCompany ? "Planned" : "Submitted",
      `${dateTime.format(request.createdAt)}${request.submittedByName ? ` by ${request.submittedByName}` : request.plannedByCompany ? " by our team" : ""}`,
    ],
  ];

  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center" wrap="wrap" role="group" aria-label="Request status">
        <StatusBadge status={status} />
        <StatusBadge status={`urgency.${request.urgency}`} />
      </HStack>
      {children}
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
        <VStack gap={4}>
          <Panel title={request.plannedByCompany ? "What is planned" : "What was asked"} isRegion regionLabel="What was asked">
            <Text>{request.description}</Text>
            <MetadataList>
              {details.map(([label, value]) => (
                <MetadataListItem key={label} label={label}>
                  {value}
                </MetadataListItem>
              ))}
            </MetadataList>
          </Panel>
          {request.messages.length > 0 ? (
            <Panel title="Questions and answers" isRegion>
              <MessageRows label="Questions and answers" messages={request.messages} />
            </Panel>
          ) : null}
          {request.attachments.length > 0 ? (
            <Panel title="Photos and documents" isRegion>
              <HStack gap={4} wrap="wrap" vAlign="start">
                {request.attachments.map((file) =>
                  file.mimeType.startsWith("image/") ? (
                    <EvidencePhoto key={file.fileId} href={`/api/files/${file.fileId}`} name={file.name} detail="Photo" />
                  ) : (
                    <Link key={file.fileId} href={`/api/files/${file.fileId}`} isExternalLink>
                      {file.name}
                    </Link>
                  ),
                )}
              </HStack>
            </Panel>
          ) : null}
        </VStack>
        <VStack gap={4}>
        <Panel title="What happened" isRegion>
          <RecordRows
            label="Steps of this request"
            rows={request.events.map((event) => ({
              id: event.id,
              title: EVENT_LABEL[event.type] ?? event.type,
              detail: (
                <Text type="supporting" color="secondary">
                  {dateTime.format(event.at)}
                  {event.actorName ? `, ${event.actorName}` : ""}
                  {event.note ? `. ${event.note}` : ""}
                </Text>
              ),
            }))}
          />
        </Panel>
        {aside}
        </VStack>
      </Grid>
    </VStack>
  );
}
