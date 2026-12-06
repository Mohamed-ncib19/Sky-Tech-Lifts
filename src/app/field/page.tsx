import type { Metadata } from "next";
import { groupMyTasks } from "@/domain/task-order";
import { REQUEST_CATEGORIES } from "@/domain/maintenance-request";
import { requireArea } from "@/modules/identity/session";
import { listMyInterventions } from "@/modules/maintenance";
import { listProjects } from "@/modules/projects";
import { listMyTasks } from "@/modules/tasks";
import { Button, Card, Heading, HStack, Text, VStack } from "@/ui/ds";
import { Glyph } from "@/ui/icons";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { formatDate } from "@/ui/format";
import { DueToken, RecordRows, TaskRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Today" };

const NEXT_BUTTON: Record<string, string> = { rejected: "Open and fix", in_progress: "Continue", assigned: "Open and start" };

// The personal home (CHF-11..13): the one task to open first, then the rest of
// the caller's own work in the order it should be done.
export default async function FieldHomePage() {
  const session = await requireArea("field");
  const [tasks, projects, allVisits] = await Promise.all([
    listMyTasks(session.ctx),
    listProjects(session.ctx),
    listMyInterventions(session.ctx),
  ]);
  const visits = allVisits.filter((visit) => visit.status !== "completed");
  const { now, blocked, waiting, next } = groupMyTasks(tasks);
  const late = now.filter((task) => task.overdue).length;
  const firstName = session.user.fullName.split(" ")[0];
  const summary =
    now.length === 0
      ? visits.length === 0
        ? "Nothing to do right now."
        : visits.length === 1
          ? "1 maintenance visit."
          : `${visits.length} maintenance visits.`
      : [
          now.length === 1 ? "1 task to do" : `${now.length} tasks to do`,
          late > 0 ? `${late} late` : null,
          visits.length > 0 ? (visits.length === 1 ? "1 maintenance visit" : `${visits.length} maintenance visits`) : null,
          waiting.length > 0 ? `${waiting.length} waiting for approval` : null,
        ]
          .filter(Boolean)
          .join(", ") + ".";

  if (tasks.length === 0 && projects.length === 0 && allVisits.length === 0) {
    return (
      <Page title={`Hello, ${firstName}`}>
        <EmptyState
          title="No work is assigned to you yet"
          description="Projects, tasks and maintenance visits appear here as soon as an administrator assigns them."
        />
      </Page>
    );
  }

  return (
    <Page title={`Hello, ${firstName}`}>
      <Text color="secondary">{summary}</Text>

      {next ? (
        <Card role="region" aria-label="Next up">
          <VStack gap={3}>
            <HStack gap={2} vAlign="center">
              <Glyph name="today" color="accent" />
              <Text weight="semibold" color="accent">
                Next up
              </Text>
            </HStack>
            <VStack gap={1}>
              <Heading level={3} accessibilityLevel={2}>
                {next.title}
              </Heading>
              <Text color="secondary">{next.projectName}</Text>
            </VStack>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <StatusBadge status={next.status} />
              <DueToken date={next.dueDate} overdue={next.overdue} />
            </HStack>
            <Button label={NEXT_BUTTON[next.status] ?? "Open"} href={`/field/tasks/${next.id}`} variant="primary" size="lg" />
          </VStack>
        </Card>
      ) : null}

      {visits.length > 0 ? (
        <Panel title="My interventions" isRegion>
          <RecordRows
            label="My interventions"
            rows={visits.map((visit) => ({
              id: visit.id,
              href: `/field/interventions/${visit.id}`,
              title: `${visit.reference}, ${REQUEST_CATEGORIES[visit.category]}`,
              detail: (
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    {visit.customerName}, {visit.buildingName}, {visit.elevatorReference}
                  </Text>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text weight="semibold">
                      {visit.scheduledTime ? `${formatDate(visit.scheduledDate)} at ${visit.scheduledTime}` : formatDate(visit.scheduledDate)}
                    </Text>
                    <StatusBadge status={`visit.${visit.status}`} />
                  </HStack>
                </VStack>
              ),
            }))}
          />
        </Panel>
      ) : null}

      {now.length > 1 ? (
        <Panel title="Then" isRegion regionLabel="My tasks">
          <TaskRows label="My tasks" tasks={now.slice(1)} area="field" />
        </Panel>
      ) : null}

      {blocked.length > 0 ? (
        <Panel title="Blocked" isRegion>
          <TaskRows label="Blocked tasks" tasks={blocked} area="field" />
        </Panel>
      ) : null}

      {waiting.length > 0 ? (
        <Panel title="Waiting for approval" isRegion>
          <TaskRows label="Tasks waiting for approval" tasks={waiting} area="field" />
        </Panel>
      ) : null}

      {now.length === 0 && blocked.length === 0 && waiting.length === 0 && visits.length === 0 ? (
        <EmptyState
          compact
          title="No open task"
          description="Completed tasks stay on their project."
          actionLabel={projects.length > 0 ? "My projects" : undefined}
          actionHref="/field/projects"
        />
      ) : null}
    </Page>
  );
}
