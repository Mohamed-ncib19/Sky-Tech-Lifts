"use client";

import type { ReactNode } from "react";
import { type RequestCategory, type RequestUrgency } from "@/domain/maintenance-request";
import { categoryLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { EvidencePhoto } from "./completion-forms";
import { Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { formatDate, formatDateTime } from "./format";
import { Panel } from "./kpi";
import { StatusBadge } from "./status-badge";
import { RecordRows } from "./work-lists";

const EVENT_LABEL_EN: Record<string, string> = {
  request_submitted: "Request submitted",
  inspection_planned: "Visit planned by the company",
  request_approved: "Request approved",
  request_rejected: "Request rejected",
  info_requested: "More information asked",
  client_replied: "Client answered",
  appointment_confirmed: "Appointment confirmed",
  appointment_rescheduled: "Appointment moved",
  intervention_assigned: "Visit assigned",
  intervention_reassigned: "Visit reassigned",
  intervention_started: "Visit started",
  report_submitted: "Report sent",
  report_returned: "Report returned",
  intervention_completed: "Visit completed",
  follow_up_planned: "Follow-up visit planned",
};

const EVENT_LABEL_FR: Record<string, string> = {
  request_submitted: "Demande envoyée",
  inspection_planned: "Visite planifiée par l'entreprise",
  request_approved: "Demande approuvée",
  request_rejected: "Demande refusée",
  info_requested: "Précisions demandées",
  client_replied: "Réponse du client",
  appointment_confirmed: "Rendez-vous confirmé",
  appointment_rescheduled: "Rendez-vous déplacé",
  intervention_assigned: "Visite assignée",
  intervention_reassigned: "Visite réassignée",
  intervention_started: "Intervention démarrée",
  report_submitted: "Rapport envoyé",
  report_returned: "Rapport renvoyé",
  intervention_completed: "Intervention terminée",
  follow_up_planned: "Visite de suivi planifiée",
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
  plannedByCompany?: boolean;
  attachments: { fileId: string; name: string; mimeType: string }[];
  events: { id: string; type: string; at: Date; actorName: string | null; note?: string | null }[];
  appointment?: { date: Date; time: string | null } | null;
  messages: RequestMessage[];
};

export function MessageRows({ label, messages }: { label: string; messages: RequestMessage[] }) {
  const { locale } = usePreferences();
  const fr = locale === "fr";
  return (
    <RecordRows
      label={label}
      rows={messages.map((message) => ({
        id: message.id,
        title: <Text>{message.body}</Text>,
        detail: (
          <Text type="supporting" color="secondary">
            {message.authorName ?? (message.fromClient ? (fr ? "Client" : "Client") : fr ? "Notre équipe" : "Our team")},{" "}
            {formatDateTime(message.at, locale)}
          </Text>
        ),
      }))}
    />
  );
}

// One maintenance request: its state, what was asked, the files, what happened.
export function RequestView({
  request,
  status,
  showCustomer,
  aside,
  children,
}: {
  request: RequestDetail;
  status: string;
  showCustomer?: boolean;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const { locale, t } = usePreferences();
  const fr = locale === "fr";
  const eventLabels = fr ? EVENT_LABEL_FR : EVENT_LABEL_EN;

  const preferred = request.preferredTime
    ? `${formatDate(request.preferredDate, locale)}, ${fr ? "vers" : "around"} ${request.preferredTime}`
    : formatDate(request.preferredDate, locale);
  const details: [string, string][] = [
    ...(showCustomer ? ([[t("col.customer"), request.customerName]] as [string, string][]) : []),
    [t("col.buildings"), request.buildingName],
    [t("col.elevator"), [request.elevatorReference, request.elevatorType].filter(Boolean).join(", ")],
    [fr ? "Catégorie" : "Category", categoryLabel(request.category, locale)],
    ...(request.plannedByCompany ? [] : ([[t("col.askedFor"), preferred]] as [string, string][])),
    ...(request.appointment
      ? ([
          [
            t("col.appointment"),
            request.appointment.time
              ? `${formatDate(request.appointment.date, locale)} ${t("portal.atTime", { time: request.appointment.time })}`
              : formatDate(request.appointment.date, locale),
          ],
        ] as [string, string][])
      : []),
    [
      request.plannedByCompany ? (fr ? "Planifiée" : "Planned") : fr ? "Envoyée" : "Submitted",
      `${formatDateTime(request.createdAt, locale)}${
        request.submittedByName
          ? ` ${fr ? "par" : "by"} ${request.submittedByName}`
          : request.plannedByCompany
            ? ` ${fr ? "par notre équipe" : "by our team"}`
            : ""
      }`,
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
          <Panel
            title={
              request.plannedByCompany
                ? fr
                  ? "Intervention prévue"
                  : "What is planned"
                : fr
                  ? "Demande du client"
                  : "What was asked"
            }
            isRegion
            regionLabel="What was asked">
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
            <Panel title={fr ? "Questions et réponses" : "Questions and answers"} isRegion>
              <MessageRows label={fr ? "Questions et réponses" : "Questions and answers"} messages={request.messages} />
            </Panel>
          ) : null}
          {request.attachments.length > 0 ? (
            <Panel title={fr ? "Photos et documents" : "Photos and documents"} isRegion>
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
          <Panel title={fr ? "Historique de la demande" : "What happened"} isRegion>
            <RecordRows
              label={fr ? "Étapes de la demande" : "Steps of this request"}
              rows={request.events.map((event) => ({
                id: event.id,
                title: eventLabels[event.type] ?? event.type,
                detail: (
                  <Text type="supporting" color="secondary">
                    {formatDateTime(event.at, locale)}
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
