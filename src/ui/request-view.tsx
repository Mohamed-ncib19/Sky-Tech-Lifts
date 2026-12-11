"use client";

import type { ReactNode } from "react";
import { type RequestCategory, type RequestUrgency } from "@/domain/maintenance-request";
import { categoryLabel, type TranslationKey, elevatorTypeLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import { EvidencePhoto } from "./completion-forms";
import { Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "./ds";
import { formatDate, formatDateTime } from "./format";
import { Panel } from "./kpi";
import { RecordRows } from "./work-lists";

// The events of a request, by the key the module records them under.
const EVENTS = [
  "request_submitted",
  "inspection_planned",
  "request_approved",
  "request_rejected",
  "info_requested",
  "client_replied",
  "appointment_confirmed",
  "appointment_rescheduled",
  "intervention_assigned",
  "intervention_reassigned",
  "intervention_started",
  "report_submitted",
  "report_returned",
  "intervention_completed",
  "follow_up_planned",
  "lead_changed",
];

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
  // For the people who go there (administration, chief): where, who to
  // call, the elevator as they will find it, the month of a monthly visit.
  siteAddress?: string | null;
  siteContact?: string | null;
  elevatorSerial?: string | null;
  elevatorMake?: string | null;
  period?: string | null;
};

export function MessageRows({ label, messages }: { label: string; messages: RequestMessage[] }) {
  const { locale, t } = usePreferences();
  return (
    <RecordRows
      label={label}
      rows={messages.map((message) => ({
        id: message.id,
        title: <Text>{message.body}</Text>,
        detail: (
          <Text type="supporting" color="secondary">
            {message.authorName ?? (message.fromClient ? t("maint.client") : t("maint.ourTeam"))}, {formatDateTime(message.at, locale)}
          </Text>
        ),
      }))}
    />
  );
}

// "décembre 2026" from "2026-12".
const monthOf = (period: string, locale: string) =>
  new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}-01T00:00:00Z`));

// One maintenance request (admin and portal). Above the columns, `children`:
// the decision or next step, full width, because it is why the page is open.
// Then two columns: on the left what was asked and the work (`main`: visit,
// reports); on the right what happened, then `aside` (notes, contracts).
// The request's status belongs to the page header, not to this view.
export function RequestView({
  request,
  showCustomer,
  main,
  aside,
  children,
}: {
  request: RequestDetail;
  showCustomer?: boolean;
  main?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const { locale, t } = usePreferences();
  const eventLabel = (type: string) => (EVENTS.includes(type) ? t(`maint.event.${type}` as TranslationKey) : type);
  const when = (date: Date, time: string | null) => (time ? t("ui.dateAtTime", { date: formatDate(date, locale), time }) : formatDate(date, locale));

  const preferred = request.preferredTime
    ? t("maint.around", { date: formatDate(request.preferredDate, locale), time: request.preferredTime })
    : formatDate(request.preferredDate, locale);
  const submitted = `${formatDateTime(request.createdAt, locale)}${
    request.submittedByName ? ` ${t("ui.byName", { name: request.submittedByName })}` : request.plannedByCompany ? ` ${t("maint.byOurTeam")}` : ""
  }`;
  const details: [string, ReactNode][] = [
    ...(showCustomer ? ([[t("col.customer"), request.customerName]] as [string, ReactNode][]) : []),
    [t("col.buildings"), [request.buildingName, request.siteAddress].filter(Boolean).join(", ")],
    ...(request.siteContact ? ([[t("chief.onSite"), request.siteContact]] as [string, ReactNode][]) : []),
    [
      t("col.elevator"),
      [
        request.elevatorReference,
        elevatorTypeLabel(request.elevatorType, locale),
        request.elevatorMake,
        request.elevatorSerial === undefined ? null : request.elevatorSerial ? t("fp.serial", { serial: request.elevatorSerial }) : t("fp.serialMissing"),
      ]
        .filter(Boolean)
        .join(", "),
    ],
    [t("maint.category"), categoryLabel(request.category, locale)],
    ...(request.period ? ([[t("chief.month"), monthOf(request.period, locale)]] as [string, ReactNode][]) : []),
    ...(request.plannedByCompany
      ? request.appointment
        ? []
        : ([[t("chief.plannedFor"), formatDate(request.preferredDate, locale)]] as [string, ReactNode][])
      : ([[t("col.askedFor"), preferred]] as [string, ReactNode][])),
    ...(request.appointment ? ([[t("col.appointment"), when(request.appointment.date, request.appointment.time)]] as [string, ReactNode][]) : []),
    [request.plannedByCompany ? t("maint.planned") : t("maint.submitted"), submitted],
  ];

  return (
    <VStack gap={5}>
      {children}
      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
        <VStack gap={5}>
          <Panel title={request.plannedByCompany ? t("maint.whatPlanned") : t("maint.whatAsked")} isRegion>
            <Text>{request.description}</Text>
            <MetadataList>
              {details.map(([label, value]) => (
                <MetadataListItem key={label} label={label}>
                  {value}
                </MetadataListItem>
              ))}
            </MetadataList>
          </Panel>
          {request.attachments.length > 0 ? (
            <Panel title={t("maint.attachments")} isRegion>
              <HStack gap={4} wrap="wrap" vAlign="start">
                {request.attachments.map((file) =>
                  file.mimeType.startsWith("image/") ? (
                    <EvidencePhoto key={file.fileId} href={`/api/files/${file.fileId}`} name={file.name} detail={t("maint.photo")} />
                  ) : (
                    <Link key={file.fileId} href={`/api/files/${file.fileId}`} isExternalLink>
                      {file.name}
                    </Link>
                  ),
                )}
              </HStack>
            </Panel>
          ) : null}
          {request.messages.length > 0 ? (
            <Panel title={t("maint.questions")} isRegion>
              <MessageRows label={t("maint.questions")} messages={request.messages} />
            </Panel>
          ) : null}
          {main}
        </VStack>
        <VStack gap={5}>
          <Panel title={t("maint.timeline")} isRegion>
            <RecordRows
              label={t("maint.timelineLabel")}
              rows={[...request.events].reverse().map((event) => ({
                id: event.id,
                title: eventLabel(event.type),
                detail: (
                  <Text type="supporting" color="secondary">
                    {[formatDateTime(event.at, locale), event.actorName].filter(Boolean).join(", ")}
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
