import type { getEmployeeWorkHistory } from "@/modules/dashboard";
import { Grid, Link, Text } from "./ds";
import { formatDate } from "./format";
import { KpiCard, Panel } from "./kpi";
import { RecordRows } from "./work-lists";

type History = Awaited<ReturnType<typeof getEmployeeWorkHistory>>;
type Assignment = History["projects"]["current"][number];

const COLUMNS = { minWidth: 160, max: 4, repeat: "fit" } as const;
const ROLE: Record<string, string> = { manager: "Manager", chief: "Chief", technician: "Technician" };

const assignmentRows = (rows: Assignment[]) =>
  rows.map((row, index) => ({
    id: `${row.projectId}-${row.role}-${index}`,
    title: <Link href={`/admin/projects/${row.projectId}`}>{row.projectName}</Link>,
    detail: (
      <Text type="supporting" color="secondary">
        {ROLE[row.role] ?? row.role}, {row.until ? `${formatDate(row.since)} to ${formatDate(row.until)}` : `since ${formatDate(row.since)}`}
      </Text>
    ),
  }));

// What a person did (CHF-09): projects, tasks, maintenance visits and final
// completions, with how often their work was approved or sent back.
export function WorkHistory({ history }: { history: History }) {
  const { projects, tasks, visits, completions } = history;
  const person = `person=${history.employee.id}`;
  return (
    <>
      <Panel title="Tasks" isRegion>
        <Grid columns={COLUMNS} gap={4}>
          <KpiCard label="Tasks held" value={tasks.total} note={`${tasks.completed} completed`} href={tasks.total > 0 ? `/admin/tasks?${person}` : undefined} />
          <KpiCard label="Open tasks" value={tasks.open} note={tasks.overdue > 0 ? `${tasks.overdue} overdue` : "None overdue"} href={tasks.open > 0 ? `/admin/tasks?view=open&${person}` : undefined} />
          <KpiCard label="Work approved" value={tasks.approved} note="Times a task was approved" />
          <KpiCard label="Work sent back" value={tasks.rejected} note="Times a task was rejected" />
        </Grid>
      </Panel>

      <Panel title="Projects" isRegion>
        {projects.current.length === 0 && projects.past.length === 0 ? (
          <Text color="secondary">Not assigned to a project yet.</Text>
        ) : (
          <>
            {projects.current.length > 0 ? <RecordRows label="Current projects" rows={assignmentRows(projects.current)} /> : <Text color="secondary">No current project.</Text>}
            {projects.past.length > 0 ? (
              <>
                <Text type="supporting" color="secondary">
                  Earlier
                </Text>
                <RecordRows label="Earlier projects" rows={assignmentRows(projects.past)} />
              </>
            ) : null}
          </>
        )}
      </Panel>

      <Panel title="Maintenance visits and final completions" isRegion>
        <Grid columns={COLUMNS} gap={4}>
          <KpiCard label="Visits held" value={visits.total} note={`${visits.completed} completed, ${visits.open} open`} />
          <KpiCard label="Visit reports" value={visits.reportsApproved} note={`approved; ${visits.reportsReturned} returned`} />
          <KpiCard label="Final completions" value={completions.submitted} note={`${completions.approved} approved, ${completions.returned} returned`} />
        </Grid>
      </Panel>
    </>
  );
}
