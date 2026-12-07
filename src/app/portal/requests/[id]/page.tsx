import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { replyToRequestAction } from "@/app/maintenance-actions";
import { getTranslator } from "@/i18n/server";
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
import { ReasonForm } from "@/ui/task-forms";

export const metadata: Metadata = { title: "Request" };

// One request as its client sees it. Right after sending, the same page is
// the confirmation screen (CLP-12): reference, requested date, what is next.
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
  const fr = locale === "fr";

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
      actions={submitted ? <Button label={fr ? "Toutes mes demandes" : "All my requests"} href="/portal/requests" variant="secondary" /> : null}>
      {status !== "rejected" && status !== "cancelled" ? (
        <FloorIndicator label={t("stepper.request.label")} steps={lifecycleSteps} activeStep={activeStep} />
      ) : null}
      <RequestView request={request} status={`client.${status}`}>
        {submitted && status === "pending_review" ? (
          <Banner
            status="success"
            title={fr ? `Demande envoyée. Votre référence est ${request.reference}.` : `Request sent. Your reference is ${request.reference}.`}
            description={
              fr
                ? `Vous avez souhaité le ${asked}. Nous examinons votre demande et confirmerons le rendez-vous ici.`
                : `You asked for ${asked}. This is your preferred date, not an appointment yet: we review the request and confirm the appointment here.`
            }
          />
        ) : status === "pending_review" ? (
          <Banner
            status="info"
            title={fr ? "Nous examinons votre demande" : "We are reviewing your request"}
            description={
              fr
                ? `Aucun rendez-vous n'est encore fixé. Date souhaitée : ${asked}.`
                : `No appointment is set yet. You asked for ${asked}; we confirm the appointment after the review.`
            }
          />
        ) : null}
        {status === "info_needed" ? (
          <Panel title={fr ? "Information complémentaire demandée" : "We need one more thing from you"} isRegion regionLabel={t("common.nextStep")}>
            <Text>{question?.body ?? (fr ? "Merci de nous donner plus de précisions sur votre demande." : "Please give us more details about your request.")}</Text>
            <ReasonForm
              action={replyToRequestAction.bind(null, request.id)}
              label={fr ? "Votre réponse" : "Your answer"}
              button={fr ? "Envoyer la réponse" : "Send answer"}
            />
          </Panel>
        ) : null}
        {status === "appointment_confirmed" && request.appointment ? (
          <Banner
            status="success"
            title={
              fr
                ? `Rendez-vous confirmé : ${request.appointment.time ? `${formatDate(request.appointment.date, locale)} à ${request.appointment.time}` : formatDate(request.appointment.date, locale)}`
                : `Appointment confirmed: ${request.appointment.time ? `${formatDate(request.appointment.date)} at ${request.appointment.time}` : formatDate(request.appointment.date)}`
            }
            description={
              request.plannedByCompany
                ? fr
                  ? "Visite planifiée dans le cadre de votre contrat de maintenance."
                  : "We planned this visit under your maintenance contract."
                : fr
                  ? `Date souhaitée initialement : ${asked}. La date ci-dessus est votre rendez-vous confirmé.`
                  : `You asked for ${asked}. The date above is the confirmed appointment.`
            }
          />
        ) : null}
        {status === "in_progress" ? (
          <Banner
            status="info"
            title={fr ? "L'intervention est en cours" : "The visit is in progress"}
            description={fr ? "Vous serez informé ici dès que l'intervention sera terminée." : "We tell you here as soon as the work is completed."}
          />
        ) : null}
        {status === "completed" ? (
          <Banner
            status="success"
            title={fr ? "Maintenance terminée" : "Maintenance completed"}
            description={fr ? "Le détail de l'intervention est ci-dessous." : "What was done is below."}
          />
        ) : null}
        {request.visits.map((visit) => (
          <Panel
            key={visit.reference}
            title={
              visit.completedOn
                ? fr
                  ? `Travaux effectués le ${formatDate(visit.completedOn, locale)}`
                  : `Work done on ${formatDate(visit.completedOn)}`
                : fr
                  ? "Travaux effectués"
                  : "Work done"
            }
            isRegion
            regionLabel={`Work done ${visit.reference}`}>
            <ReportBody label={`Visit ${visit.reference}`} report={visit} />
          </Panel>
        ))}
        {status === "awaiting_appointment" ? (
          <Banner
            status="success"
            title={fr ? "Demande approuvée" : "Request approved"}
            description={
              fr
                ? `Nous confirmerons bientôt la date du rendez-vous (date souhaitée : ${asked}).`
                : `We will confirm the appointment date here. You asked for ${asked}; it is not an appointment yet.`
            }
          />
        ) : null}
        {status === "rejected" ? (
          <Banner status="error" title={fr ? "Demande refusée" : "Request rejected"} description={request.rejectionReason ?? undefined} />
        ) : null}
      </RequestView>
    </Page>
  );
}
