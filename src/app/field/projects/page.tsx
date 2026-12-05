import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { listProjects } from "@/modules/projects";
import { summarizeTasksByProject } from "@/modules/tasks";
import { HStack, Text, VStack } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { TaskProgress } from "@/ui/task-progress";
import { DueToken, RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Projects" };

// The projects the caller works on, open ones first.
export default async function FieldProjectsPage() {
  const session = await requireArea("field");
  const [projects, tasks] = await Promise.all([listProjects(session.ctx), summarizeTasksByProject(session.ctx)]);
  const done = (status: string) => (status === "completed" || status === "cancelled" ? 1 : 0);
  const ordered = [...projects].sort((a, b) => done(a.status) - done(b.status));

  return (
    <Page title="Projects">
      {ordered.length === 0 ? (
        <EmptyState title="You are not on a project team yet" description="A project appears here as soon as you are added to its team." />
      ) : (
        <Panel title="My projects" isRegion>
          <RecordRows
            label="My projects"
            rows={ordered.map((project) => {
              const summary = tasks[project.id] ?? { total: 0, completed: 0 };
              return {
                id: project.id,
                href: `/field/projects/${project.id}`,
                title: project.name,
                detail: (
                  <VStack gap={2}>
                    <Text type="supporting" color="secondary">
                      {project.customerName}, {project.buildingName}
                    </Text>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <StatusBadge status={project.status} />
                      {done(project.status) ? null : <DueToken date={project.expectedEndDate} overdue={project.delayed} />}
                    </HStack>
                    <TaskProgress label={`Tasks of ${project.name}`} completed={summary.completed} total={summary.total} />
                  </VStack>
                ),
              };
            })}
          />
        </Panel>
      )}
    </Page>
  );
}
