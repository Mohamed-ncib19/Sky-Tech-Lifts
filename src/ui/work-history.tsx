import type { getEmployeeWorkHistory } from "@/modules/dashboard";
import { labelFor, type TranslationKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/types";
import { getTranslator } from "@/i18n/server";
import { Grid, Link, Text } from "./ds";
import { formatDate } from "./format";
import { KpiCard, Panel } from "./kpi";
import { RecordRows } from "./work-lists";

type History = Awaited<ReturnType<typeof getEmployeeWorkHistory>>;
type Assignment = History["projects"]["current"][number];

const COLUMNS = { minWidth: 160, max: 4, repeat: "fit" } as const;
type T = (key: TranslationKey, values?: Record<string, string | number>) => string;

const assignmentRows = (rows: Assignment[], t: T, locale: Locale) =>
  rows.map((row, index) => ({
    id: `${row.projectId}-${row.role}-${index}`,
    title: <Link href={`/admin/projects/${row.projectId}`}>{row.projectName}</Link>,
    detail: (
      <Text type="supporting" color="secondary">
        {labelFor("teamRole", row.role, locale)},{" "}
        {row.until
          ? t("ui.dateRange", { from: formatDate(row.since, locale), to: formatDate(row.until, locale) })
          : t("wh.since", { date: formatDate(row.since, locale) })}
      </Text>
    ),
  }));

// What a person did (CHF-09): projects, tasks, maintenance visits and final
// completions, with how often their work was approved or sent back.
export async function WorkHistory({ history }: { history: History }) {
  const { locale, t } = await getTranslator();
  const { projects, tasks, visits, completions } = history;
  const person = `person=${history.employee.id}`;
  return (
    <>
      <Panel title={t("nav.tasks")} isRegion>
        <Grid columns={COLUMNS} gap={4}>
          <KpiCard label={t("wh.tasksHeld")} value={tasks.total} note={t("wh.completed", { count: tasks.completed })} href={tasks.total > 0 ? `/admin/tasks?${person}` : undefined} />
          <KpiCard label={t("wh.openTasks")} value={tasks.open} note={tasks.overdue > 0 ? t("wh.overdue", { count: tasks.overdue }) : t("wh.noneOverdue")} href={tasks.open > 0 ? `/admin/tasks?view=open&${person}` : undefined} />
          <KpiCard label={t("wh.approved")} value={tasks.approved} note={t("wh.approvedNote")} />
          <KpiCard label={t("wh.sentBack")} value={tasks.rejected} note={t("wh.sentBackNote")} />
        </Grid>
      </Panel>

      <Panel title={t("nav.projects")} isRegion>
        {projects.current.length === 0 && projects.past.length === 0 ? (
          <Text color="secondary">{t("wh.noProject")}</Text>
        ) : (
          <>
            {projects.current.length > 0 ? <RecordRows label={t("wh.current")} rows={assignmentRows(projects.current, t, locale)} /> : <Text color="secondary">{t("wh.noCurrent")}</Text>}
            {projects.past.length > 0 ? (
              <>
                <Text type="supporting" color="secondary">
                  {t("wh.earlier")}
                </Text>
                <RecordRows label={t("wh.earlierProjects")} rows={assignmentRows(projects.past, t, locale)} />
              </>
            ) : null}
          </>
        )}
      </Panel>

      <Panel title={t("wh.visitsAndCompletions")} isRegion>
        <Grid columns={COLUMNS} gap={4}>
          <KpiCard label={t("wh.visits")} value={visits.total} note={t("wh.visitsNote", { completed: visits.completed, open: visits.open })} />
          <KpiCard label={t("wh.reports")} value={visits.reportsApproved} note={t("wh.reportsNote", { returned: visits.reportsReturned })} />
          <KpiCard label={t("wh.completions")} value={completions.submitted} note={t("wh.completionsNote", { approved: completions.approved, returned: completions.returned })} />
        </Grid>
      </Panel>
    </>
  );
}
