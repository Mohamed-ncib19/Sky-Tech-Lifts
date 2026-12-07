import type { Metadata } from "next";
import { groupMyTasks } from "@/domain/task-order";
import { categoryLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listMyInterventions } from "@/modules/maintenance";
import { listProjects } from "@/modules/projects";
import { listMyTasks } from "@/modules/tasks";
import { Button, Card, Grid, Heading, HStack, Text, VStack } from "@/ui/ds";
import { formatDate, formatTodayHeading } from "@/ui/format";
import { Glyph } from "@/ui/icons";
import { EmptyState, KpiCard, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { DueToken, RecordRows, TaskRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Today" };

// The personal field dashboard: greeting, quick stats, priority next task,
// scheduled maintenance visits, and remaining tasks in clear order.
export default async function FieldHomePage() {
  const [session, { locale, t }] = await Promise.all([requireArea("field"), getTranslator()]);
  const [tasks, projects, allVisits] = await Promise.all([
    listMyTasks(session.ctx),
    listProjects(session.ctx),
    listMyInterventions(session.ctx),
  ]);
  const visits = allVisits.filter((visit) => visit.status !== "completed");
  const { now, blocked, waiting, next } = groupMyTasks(tasks);
  const late = now.filter((task) => task.overdue).length;
  const firstName = session.user.fullName.split(" ")[0];
  const todayStr = formatTodayHeading(new Date(), locale);

  const nextActionLabel = (status: string) => {
    if (status === "rejected") return t("field.btn.rejected");
    if (status === "in_progress") return t("field.btn.in_progress");
    if (status === "assigned") return t("field.btn.assigned");
    return t("field.btn.open");
  };

  if (tasks.length === 0 && projects.length === 0 && allVisits.length === 0) {
    return (
      <Page title={t("greeting.hello", { name: firstName })} subtitle={`${todayStr} · ${t("greeting.fieldSubtitle")}`}>
        <EmptyState title={t("field.empty.title")} description={t("field.empty.desc")} />
      </Page>
    );
  }

  return (
    <Page title={t("greeting.hello", { name: firstName })} subtitle={`${todayStr} · ${t("greeting.fieldSubtitle")}`}>
      {/* Quick overview strip */}
      <Grid columns={{ minWidth: 130, max: 4, repeat: "fit" }} gap={3}>
        <KpiCard label={t("field.stat.toDo")} value={now.length} tone={now.length > 0 ? "accent" : "default"} icon="tasks" />
        <KpiCard label={t("field.stat.late")} value={late} tone={late > 0 ? "error" : "default"} icon="problem" />
        <KpiCard label={t("field.stat.visits")} value={visits.length} tone={visits.length > 0 ? "warning" : "default"} icon="maintenance" />
        <KpiCard label={t("field.stat.waiting")} value={waiting.length} tone="default" icon="review" />
      </Grid>

      {next ? (
        <Card role="region" aria-label={t("field.nextUp")} variant="blue" elevation="low" padding={5}>
          <VStack gap={3}>
            <HStack gap={2} vAlign="center">
              <Glyph name="today" color="accent" />
              <Text weight="semibold" color="accent">
                {t("field.nextUp")}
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
            <Button label={nextActionLabel(next.status)} href={`/field/tasks/${next.id}`} variant="primary" size="lg" />
          </VStack>
        </Card>
      ) : null}

      {visits.length > 0 ? (
        <Panel title={t("field.myInterventions")} isRegion>
          <RecordRows
            label={t("field.myInterventions")}
            rows={visits.map((visit) => ({
              id: visit.id,
              href: `/field/interventions/${visit.id}`,
              title: `${visit.reference} · ${categoryLabel(visit.category, locale)}`,
              detail: (
                <VStack gap={2}>
                  <Text type="supporting" color="secondary">
                    {visit.customerName}, {visit.buildingName} · {visit.elevatorReference}
                  </Text>
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text weight="semibold">
                      {visit.scheduledTime
                        ? `${formatDate(visit.scheduledDate, locale)} ${t("portal.atTime", { time: visit.scheduledTime })}`
                        : formatDate(visit.scheduledDate, locale)}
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
        <Panel title={t("field.then")} isRegion regionLabel={t("field.then")}>
          <TaskRows label={t("field.then")} tasks={now.slice(1)} area="field" />
        </Panel>
      ) : null}

      {blocked.length > 0 ? (
        <Panel title={t("field.blocked")} isRegion>
          <TaskRows label={t("field.blocked")} tasks={blocked} area="field" />
        </Panel>
      ) : null}

      {waiting.length > 0 ? (
        <Panel title={t("field.waiting")} isRegion>
          <TaskRows label={t("field.waiting")} tasks={waiting} area="field" />
        </Panel>
      ) : null}

      {now.length === 0 && blocked.length === 0 && waiting.length === 0 && visits.length === 0 ? (
        <EmptyState
          compact
          title={t("field.noOpenTask.title")}
          description={t("field.noOpenTask.desc")}
          actionLabel={projects.length > 0 ? t("field.myProjects") : undefined}
          actionHref="/field/projects"
        />
      ) : null}
    </Page>
  );
}
