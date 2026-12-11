import { notFound } from "next/navigation";
import { categoryLabel, elevatorTypeLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listLedWork } from "@/modules/maintenance";
import { can } from "@/server/policy/can";
import { Grid, HStack, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { RecordRows } from "@/ui/work-lists";

export const generateMetadata = pageTitle("chief.myWork");

type Work = Awaited<ReturnType<typeof listLedWork>>["toSchedule"][number];

// The work given to a maintenance or repair chief, by what it waits for: a
// date, a technician, the technician's visit, the chief's approval of the
// report. Each row opens the request, where the chief takes the step.
export default async function ChiefWorkPage() {
  const [session, { locale, t }] = await Promise.all([requireArea("field"), getTranslator()]);
  if (!can(session.ctx, "maintenance.lead")) notFound();
  const work = await listLedWork(session.ctx);
  const date = (value: Date) => formatDate(value, locale);

  const rows = (list: Work[]) =>
    list.map((row) => ({
      id: row.id,
      href: `/field/maintenance/${row.id}`,
      title: `${row.reference} · ${categoryLabel(row.category, locale)}`,
      detail: (
        <VStack gap={1.5}>
          <Text type="supporting" color="secondary">
            {[row.customerName, row.buildingName, [row.elevatorReference, elevatorTypeLabel(row.elevatorType, locale)].filter(Boolean).join(", ")].join(" · ")}
          </Text>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text weight="semibold">
              {row.visit
                ? row.visit.scheduledTime
                  ? t("ui.dateAtTime", { date: date(row.visit.scheduledDate), time: row.visit.scheduledTime })
                  : date(row.visit.scheduledDate)
                : t("chief.plannedForDay", { date: date(row.preferredDate) })}
            </Text>
            {row.visit ? <StatusBadge status={`visit.${row.visit.status}`} /> : <StatusBadge status="request.approved" />}
            {row.visit?.assigneeName ? (
              <Text type="supporting" color="secondary">
                {row.visit.assigneeName}
              </Text>
            ) : null}
          </HStack>
        </VStack>
      ),
    }));

  const sections = [
    { key: "toApprove", title: t("chief.toApprove"), list: work.toApprove },
    { key: "toSchedule", title: t("chief.toSchedule"), list: work.toSchedule },
    { key: "toAssign", title: t("chief.toAssign"), list: work.toAssign },
    { key: "inProgress", title: t("chief.inProgress"), list: work.inProgress },
  ];
  const total = sections.reduce((sum, section) => sum + section.list.length, 0);

  return (
    <Page title={t("chief.myWork")} subtitle={t("chief.myWorkDesc")}>
      <Grid columns={{ minWidth: 130, max: 4, repeat: "fit" }} gap={3}>
        <KpiCard label={t("chief.toApprove")} value={work.toApprove.length} tone={work.toApprove.length > 0 ? "accent" : "default"} icon="review" />
        <KpiCard label={t("chief.toSchedule")} value={work.toSchedule.length} tone={work.toSchedule.length > 0 ? "warning" : "default"} icon="today" />
        <KpiCard label={t("chief.toAssign")} value={work.toAssign.length} tone={work.toAssign.length > 0 ? "warning" : "default"} icon="employees" />
        <KpiCard label={t("chief.inProgress")} value={work.inProgress.length} icon="maintenance" />
      </Grid>
      {total === 0 ? (
        <EmptyState title={t("chief.emptyTitle")} description={t("chief.emptyDesc")} />
      ) : (
        sections
          .filter((section) => section.list.length > 0)
          .map((section) => (
            <Panel key={section.key} title={`${section.title} (${section.list.length})`} isRegion regionLabel={section.title}>
              <RecordRows label={section.title} rows={rows(section.list)} />
            </Panel>
          ))
      )}
    </Page>
  );
}
