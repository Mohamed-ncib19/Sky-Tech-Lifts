import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { ForbiddenError } from "@/server/errors";
import { can } from "@/server/policy/can";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, HStack, Link, Text, VStack } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { EXPORTS } from "./exports";

export const generateMetadata = pageTitle("pages.reports.title");

// The lists of the application as files (P7-002). Each line says how many
// rows the file holds now; a list the person may not see is not offered.
export default async function ReportsPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const counted = await Promise.all(
    Object.entries(EXPORTS).map(async ([name, report]) => {
      try {
        return { name, report, rows: (await report.rows(session.ctx)).length };
      } catch (error) {
        if (error instanceof ForbiddenError) return null;
        throw error;
      }
    }),
  );
  const offered = counted.filter((entry) => entry !== null);
  // The annual report is offered to whoever may read one of its parts.
  const annual = (["finance.view", "project.view_all", "maintenance.view_all", "maintenance.request.review"] as const).some((key) => can(session.ctx, key));
  const year = new Date().getUTCFullYear();
  return (
    <Page title={t("pages.reports.title")}>
      {annual ? (
        <Panel title={t("annual.title")} isRegion>
          <VStack gap={4}>
            <Text color="secondary">{t("annual.desc")}</Text>
            <HStack gap={2} wrap="wrap">
              {[year, year - 1, year - 2].map((y, i) => (
                <Button key={y} label={t("annual.download", { year: y })} href={`/admin/reports/annual/${y}?download`} variant={i === 0 ? "primary" : "secondary"} />
              ))}
            </HStack>
          </VStack>
        </Panel>
      ) : null}
      {offered.length === 0 ? (
        <EmptyState title={t("pages.reports.emptyTitle")} description={t("pages.reports.emptyDesc")} />
      ) : (
        <TableRegion label={t("pages.reports.title")}>
          <DataTable
            label={t("pages.reports.title")}
            columns={[
              { key: "report", header: t("col.report"), grow: 3, minWidth: 260 },
              { key: "rows", header: t("col.rows"), align: "end", minWidth: 80 },
              { key: "file", header: "", align: "end", minWidth: 150 },
            ]}
            rows={offered.map(({ name, report, rows }) => ({
              id: name,
              cells: {
                report: (
                  <VStack gap={0}>
                    <Text>{report.title}</Text>
                    <Text type="supporting" color="secondary">
                      {report.description}
                    </Text>
                  </VStack>
                ),
                rows,
                file:
                  rows > 0 ? (
                    <Link href={`/admin/reports/export/${name}`} download aria-label={`${t("col.download")} ${report.title}`}>
                      {t("col.download")}
                    </Link>
                  ) : (
                    <Text color="secondary">{t("pages.reports.emptyFile")}</Text>
                  ),
              },
            }))}
          />
        </TableRegion>
      )}
    </Page>
  );
}
