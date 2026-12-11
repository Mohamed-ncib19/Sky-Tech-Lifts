import { notFound } from "next/navigation";
import { replyToRequestAction } from "@/app/maintenance-actions";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { getPortalRequest } from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import { Banner, Button, Text } from "@/ui/ds";
import { FloorIndicator } from "@/ui/floor-indicator";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { ReportBody } from "@/ui/report-view";
import { RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { ReasonForm } from "@/ui/task-forms";

export const generateMetadata = pageTitle("meta.request");

// One request as its client sees it. Right after sending, the same page is
// the confirmation screen (CLP-12): reference, requested date, what is next.
// The status is in the header; one banner or one question says what happens now.
export default async function PortalRequestPage({ params, searchParams }: PageProps<"/portal/requests/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const { id } = await params;
  const { submitted } = await searchParams;
  const request = await getPortalRequest(session.ctx, id).catch((error) => {
    if (error instanceof AppError) notFound();
    throw error;
  });
  const asked = formatDate(request.preferredDate, locale);
  const status = request.status.key;
  const question = [...request.messages].reverse().find((message) => !message.fromClient);
  const when = (date: Date, time: string | null) =>
    time ? t("ui.dateAtTime", { date: formatDate(date, locale), time }) : formatDate(date, locale);

  const activeStep =
    status === "completed"
      ? 4
      : status === "in_progress"
        ? 3
        : status === "appointment_confirmed"
          ? 2
          : status === "awaiting_appointment"
            ? 1
            : 0;
  const lifecycleSteps = [
    { key: "submitted", label: t("stepper.request.submitted") },
    { key: "reviewed", label: t("stepper.request.reviewed") },
    { key: "scheduled", label: t("stepper.request.scheduled") },
    { key: "in_progress", label: t("stepper.request.inProgress") },
    { key: "closed", label: t("stepper.request.closed") },
  ];

  return (
    <Page
      title={request.reference}
      crumbs={[{ label: t("nav.requests"), href: "/portal/requests" }]}
      actions={submitted ? <Button label={t("maint.portal.all")} href="/portal/requests" variant="secondary" /> : null}
      meta={
        <>
          <StatusBadge status={`client.${status}`} />
          <Text color="secondary">{[request.buildingName, request.elevatorReference].join(" · ")}</Text>
        </>
      }>
      {status !== "rejected" && status !== "cancelled" ? (
        <FloorIndicator label={t("stepper.request.label")} steps={lifecycleSteps} activeStep={activeStep} />
      ) : null}
      <RequestView
        request={request}
        main={request.visits.map((visit) => (
          <Panel
            key={visit.reference}
            title={visit.completedOn ? t("maint.portal.workDoneOn", { date: formatDate(visit.completedOn, locale) }) : t("maint.portal.workDone")}
            isRegion
            regionLabel={`${t("maint.portal.workDone")} ${visit.reference}`}>
            <ReportBody label={`${t("maint.visit")} ${visit.reference}`} report={visit} />
          </Panel>
        ))}>
        {submitted && status === "pending_review" ? (
          <Banner
            status="success"
            title={t("maint.portal.sentTitle", { reference: request.reference })}
            description={t("maint.portal.sentDesc", { date: asked })}
          />
        ) : status === "pending_review" ? (
          <Banner status="info" title={t("maint.portal.reviewTitle")} description={t("maint.portal.reviewDesc", { date: asked })} />
        ) : null}
        {status === "info_needed" ? (
          <Panel title={t("maint.portal.infoTitle")} isRegion regionLabel={t("common.nextStep")}>
            <Text>{question?.body ?? t("maint.portal.infoFallback")}</Text>
            <ReasonForm action={replyToRequestAction.bind(null, request.id)} label={t("maint.portal.answer")} button={t("maint.portal.sendAnswer")} />
          </Panel>
        ) : null}
        {status === "awaiting_appointment" ? (
          <Banner status="success" title={t("maint.portal.approvedTitle")} description={t("maint.portal.approvedDesc", { date: asked })} />
        ) : null}
        {status === "appointment_confirmed" && request.appointment ? (
          <Banner
            status="success"
            title={t("maint.portal.confirmedTitle", { when: when(request.appointment.date, request.appointment.time) })}
            description={request.plannedByCompany ? t("maint.portal.confirmedContract") : t("maint.portal.confirmedDesc", { date: asked })}
          />
        ) : null}
        {status === "in_progress" ? (
          <Banner status="info" title={t("maint.portal.progressTitle")} description={t("maint.portal.progressDesc")} />
        ) : null}
        {status === "completed" ? <Banner status="success" title={t("maint.portal.doneTitle")} description={t("maint.portal.doneDesc")} /> : null}
        {status === "rejected" ? (
          <Banner status="error" title={t("maint.portal.rejectedTitle")} description={request.rejectionReason ?? undefined} />
        ) : null}
      </RequestView>
    </Page>
  );
}
