import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { replyToRequestAction } from "@/app/maintenance-actions";
import { requireArea } from "@/modules/identity/session";
import { getPortalRequest } from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import { Banner, Button, Text } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { Panel } from "@/ui/kpi";
import { ReportBody } from "@/ui/report-view";
import { RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";
import { ReasonForm } from "@/ui/task-forms";

export const metadata: Metadata = { title: "Request" };

// One request as its client sees it. Right after sending, the same page is
// the confirmation screen (CLP-12): reference, requested date, what is next.
// When a question is asked, answering it is the one thing to do here (CLP-13).
export default async function PortalRequestPage({ params, searchParams }: PageProps<"/portal/requests/[id]">) {
  const session = await requireArea("portal");
  const { id } = await params;
  const { submitted } = await searchParams;
  const request = await getPortalRequest(session.ctx, id).catch((error) => {
    // Another customer's request and a missing one look the same.
    if (error instanceof AppError) notFound();
    throw error;
  });
  const asked = formatDate(request.preferredDate);
  const status = request.status.key;
  const question = [...request.messages].reverse().find((message) => !message.fromClient);

  return (
    <Page
      title={request.reference}
      crumbs={[{ label: "Requests", href: "/portal/requests" }]}
      actions={submitted ? <Button label="All my requests" href="/portal/requests" variant="secondary" /> : null}>
      <RequestView request={request} status={`client.${status}`}>
        {submitted && status === "pending_review" ? (
          <Banner
            status="success"
            title={`Request sent. Your reference is ${request.reference}.`}
            description={`You asked for ${asked}. This is your preferred date, not an appointment yet: we review the request and confirm the appointment here.`}
          />
        ) : status === "pending_review" ? (
          <Banner
            status="info"
            title="We are reviewing your request"
            description={`No appointment is set yet. You asked for ${asked}; we confirm the appointment after the review.`}
          />
        ) : null}
        {status === "info_needed" ? (
          <Panel title="We need one more thing from you" isRegion regionLabel="Next step">
            <Text>{question?.body ?? "Please give us more details about your request."}</Text>
            <ReasonForm action={replyToRequestAction.bind(null, request.id)} label="Your answer" button="Send answer" />
          </Panel>
        ) : null}
        {status === "appointment_confirmed" && request.appointment ? (
          <Banner
            status="success"
            title={`Appointment confirmed: ${request.appointment.time ? `${formatDate(request.appointment.date)} at ${request.appointment.time}` : formatDate(request.appointment.date)}`}
            description={
              request.plannedByCompany
                ? "We planned this visit under your maintenance contract."
                : `You asked for ${asked}. The date above is the confirmed appointment.`
            }
          />
        ) : null}
        {status === "in_progress" ? (
          <Banner status="info" title="The visit is in progress" description="We tell you here as soon as the work is completed." />
        ) : null}
        {status === "completed" ? (
          <Banner status="success" title="Maintenance completed" description="What was done is below." />
        ) : null}
        {request.visits.map((visit) => (
          <Panel
            key={visit.reference}
            title={visit.completedOn ? `Work done on ${formatDate(visit.completedOn)}` : "Work done"}
            isRegion
            regionLabel={`Work done ${visit.reference}`}>
            <ReportBody label={`Visit ${visit.reference}`} report={visit} />
          </Panel>
        ))}
        {status === "awaiting_appointment" ? (
          <Banner
            status="success"
            title="Request approved"
            description={`We will confirm the appointment date here. You asked for ${asked}; it is not an appointment yet.`}
          />
        ) : null}
        {status === "rejected" ? (
          <Banner status="error" title="Request rejected" description={request.rejectionReason ?? undefined} />
        ) : null}
      </RequestView>
    </Page>
  );
}
