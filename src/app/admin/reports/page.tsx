import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { ForbiddenError } from "@/server/errors";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Link, Text, VStack } from "@/ui/ds";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { EXPORTS } from "./exports";

export const metadata: Metadata = { title: "Reports" };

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
  return (
    <Page title={t("pages.reports.title")}>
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
