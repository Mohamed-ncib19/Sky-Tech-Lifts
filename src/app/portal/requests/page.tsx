import type { Metadata } from "next";
import { categoryLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listPortalRequests } from "@/modules/maintenance";
import { Button, HStack, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Requests" };

// The client's maintenance requests, newest first (CLP-13).
export default async function PortalRequestsPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const requests = await listPortalRequests(session.ctx);
  const fr = locale === "fr";

  return (
    <Page
      title={t("nav.requests")}
      actions={<Button label={t("portal.requestMaintenance")} href="/portal/requests/new" variant="primary" />}>
      {requests.length === 0 ? (
        <EmptyState
          title={t("portal.noRequests")}
          description={
            fr
              ? "Envoyez une demande et suivez son traitement jusqu'à la visite."
              : "Send a request and follow it here, from our answer to the visit."
          }
          actionLabel={t("portal.requestMaintenance")}
          actionHref="/portal/requests/new"
        />
      ) : (
        <Panel title={fr ? `Vos demandes (${requests.length})` : `Your requests (${requests.length})`} isRegion regionLabel={t("nav.requests")}>
          <RecordRows
            label={t("nav.requests")}
            rows={requests.map((request) => ({
              id: request.id,
              href: `/portal/requests/${request.id}`,
              title: `${request.reference} · ${categoryLabel(request.category, locale)}`,
              detail: (
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    {request.buildingName}, {request.elevatorReference}.{" "}
                    {request.appointment
                      ? `${t("portal.appointmentOn", { date: formatDate(request.appointment.date, locale) })}${
                          request.appointment.time ? ` ${t("portal.atTime", { time: request.appointment.time })}` : ""
                        }.`
                      : `${t("portal.askedFor", { date: formatDate(request.preferredDate, locale) })}.`}
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    <StatusBadge status={`client.${request.status.key}`} />
                  </HStack>
                </VStack>
              ),
            }))}
          />
        </Panel>
      )}
    </Page>
  );
}
