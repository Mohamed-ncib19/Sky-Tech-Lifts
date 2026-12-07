import type { Metadata } from "next";
import { categoryLabel, statusLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { getPortalCustomer, listPortalBuildings } from "@/modules/customers";
import { requireArea } from "@/modules/identity/session";
import { getPortalOverview, listPortalRequests } from "@/modules/maintenance";
import { StackedHealthBar, type BreakdownSlice } from "@/ui/charts";
import { Banner, Button, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { formatDate, formatTodayHeading } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Overview" };

// The client's home: clear fleet status, quick request CTA, recent requests
// with appointment info, and company/buildings summary.
export default async function PortalHomePage() {
  const [session, { locale, t }] = await Promise.all([requireArea("portal"), getTranslator()]);
  const [customer, overview, requests, buildings] = await Promise.all([
    getPortalCustomer(session.ctx),
    getPortalOverview(session.ctx),
    listPortalRequests(session.ctx),
    listPortalBuildings(session.ctx),
  ]);
  const firstName = session.user.fullName.split(" ")[0];
  const todayStr = formatTodayHeading(new Date(), locale);
  const recent = requests.slice(0, 5);
  const company: [string, string | null][] = [
    [t("portal.address"), [customer.address, customer.city].filter(Boolean).join(", ") || null],
    [t("portal.phone"), customer.phone],
    [t("portal.email"), customer.email],
  ];

  // Summarize elevator fleet health across all client buildings
  const allElevators = buildings.flatMap((b) => b.elevators);
  const opCount = allElevators.filter((e) => e.status === "operational").length;
  const maintCount = allElevators.filter((e) => e.status === "under_maintenance").length;
  const outCount = allElevators.filter((e) => e.status === "out_of_service").length;
  const otherCount = Math.max(0, allElevators.length - opCount - maintCount - outCount);
  const fleetSlices: BreakdownSlice[] = [
    { key: "op", label: statusLabel("operational", locale), value: opCount, tone: "green" },
    { key: "other", label: statusLabel("installation_in_progress", locale), value: otherCount, tone: "blue" },
    { key: "maint", label: statusLabel("under_maintenance", locale), value: maintCount, tone: "orange" },
    { key: "out", label: statusLabel("out_of_service", locale), value: outCount, tone: "red" },
  ];

  return (
    <Page
      title={t("greeting.hello", { name: firstName })}
      subtitle={`${todayStr} · ${t("greeting.portalSubtitle")}`}
      actions={
        overview.elevators > 0 ? (
          <Button label={t("portal.requestMaintenance")} href="/portal/requests/new" variant="primary" size="lg" />
        ) : null
      }>
      {overview.buildings === 0 ? (
        <EmptyState title={t("portal.noBuildings.title")} description={t("portal.noBuildings.desc")} />
      ) : (
        <VStack gap={5}>
          <Grid columns={{ minWidth: 160, max: 4, repeat: "fit" }} gap={4}>
            <KpiCard label={t("portal.kpi.buildings")} value={overview.buildings} icon="buildings" href="/portal/buildings" />
            <KpiCard
              label={t("portal.kpi.elevators")}
              value={overview.installedElevators}
              note={t("portal.kpi.registered", { total: overview.elevators })}
              tone={outCount > 0 ? "error" : "success"}
              icon="elevators"
              href="/portal/buildings"
            />
            <KpiCard
              label={t("portal.kpi.activeRequests")}
              value={overview.activeRequests}
              tone={overview.activeRequests > 0 ? "accent" : "default"}
              icon="maintenance"
              href="/portal/requests"
            />
            <KpiCard
              label={t("portal.kpi.pendingRequests")}
              value={overview.pendingRequests}
              note={t("portal.kpi.waitingAnswer")}
              tone={overview.pendingRequests > 0 ? "warning" : "default"}
              icon="review"
              href="/portal/requests"
            />
          </Grid>

          {allElevators.length > 0 ? (
            <Panel
              title={t("portal.fleetHealth")}
              subtitle={
                maintCount + outCount > 0 ? t("portal.fleetAttention", { count: maintCount + outCount }) : t("portal.fleetHealthy")
              }
              actions={<Link href="/portal/buildings">{t("portal.yourBuildingsLink")}</Link>}>
              <StackedHealthBar label={t("portal.fleetHealth")} slices={fleetSlices} />
            </Panel>
          ) : null}

          <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} align="start">
            <Panel
              title={t("portal.yourRequests")}
              isRegion
              actions={
                requests.length > recent.length ? (
                  <Link href="/portal/requests">{t("portal.allRequests", { count: requests.length })}</Link>
                ) : null
              }>
              {recent.length === 0 ? (
                <VStack gap={3}>
                  <Text color="secondary">{t("portal.noRequests")}</Text>
                  <Banner status="info" title={t("portal.quickHelpTitle")} description={t("portal.quickHelpDesc")} />
                </VStack>
              ) : (
                <RecordRows
                  label={t("portal.yourRequests")}
                  rows={recent.map((request) => ({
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
              )}
            </Panel>

            <Panel title={customer.name} isRegion regionLabel={customer.name}>
              <VStack gap={4}>
                <MetadataList>
                  {company.map(([label, value]) => (
                    <MetadataListItem key={label} label={label}>
                      {value ?? t("common.notRecorded")}
                    </MetadataListItem>
                  ))}
                </MetadataList>
                <Banner status="info" title={t("portal.quickHelpTitle")} description={t("portal.quickHelpDesc")} />
              </VStack>
            </Panel>
          </Grid>
        </VStack>
      )}
    </Page>
  );
}
