import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { getPortalRequest } from "@/modules/maintenance";
import { AppError } from "@/server/errors";
import { Banner, Button } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { RequestView } from "@/ui/request-view";
import { Page } from "@/ui/shell";

export const metadata: Metadata = { title: "Request" };

// One request as its client sees it. Right after sending, the same page is
// the confirmation screen (CLP-12): reference, requested date, what is next.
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

  return (
    <Page
      title={request.reference}
      crumbs={[{ label: "Requests", href: "/portal/requests" }]}
      actions={submitted ? <Button label="All my requests" href="/portal/requests" variant="secondary" /> : null}>
      <RequestView request={request} status={`client.${request.status.key}`}>
        {submitted ? (
          <Banner
            status="success"
            title={`Request sent. Your reference is ${request.reference}.`}
            description={`You asked for ${asked}. This is your preferred date, not an appointment yet: we review the request and confirm the appointment here.`}
          />
        ) : request.status.key === "pending_review" ? (
          <Banner
            status="info"
            title="We are reviewing your request"
            description={`No appointment is set yet. You asked for ${asked}; we confirm the appointment after the review.`}
          />
        ) : null}
      </RequestView>
    </Page>
  );
}
