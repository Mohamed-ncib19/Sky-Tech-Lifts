"use client";

import type { Area } from "@/domain/areas";
import { usePreferences } from "@/i18n/client";
import type { listMyTasks } from "@/modules/tasks";
import { DataTable } from "./data-table";
import { HStack, Link, Text, VStack } from "./ds";
import { formatDate } from "./format";
import { StatusBadge } from "./status-badge";

type TaskRow = Awaited<ReturnType<typeof listMyTasks>>[number];

// The same task list everywhere: what, where, who, state, deadline, progress.
export function TaskTable({
  label,
  tasks,
  area,
  showProject = true,
  showAssignee = true,
}: {
  label: string;
  tasks: TaskRow[];
  area: Area;
  showProject?: boolean;
  showAssignee?: boolean;
}) {
  const { locale, t } = usePreferences();
  return (
    <DataTable
      label={label}
      columns={[
        { key: "task", header: t("nav.tasks"), minWidth: 200, grow: 2 },
        ...(showProject ? [{ key: "project", header: t("col.project"), minWidth: 160 }] : []),
        ...(showAssignee ? [{ key: "assignee", header: t("col.chief"), minWidth: 150 }] : []),
        { key: "status", header: t("col.status"), minWidth: 170 },
        { key: "due", header: t("col.due"), minWidth: 120 },
        { key: "progress", header: locale === "fr" ? "Avancement" : "Progress", minWidth: 90, align: "end" as const },
      ]}
      rows={tasks.map((task) => ({
        id: task.id,
        cells: {
          task: (
            <VStack gap={0}>
              <Link href={`/${area}/tasks/${task.id}`}>{task.title}</Link>
              <Text type="supporting" color="secondary">
                {task.requiredForCompletion
                  ? `${task.reference} · ${locale === "fr" ? "requis pour la réception" : "needed to finish the project"}`
                  : task.reference}
              </Text>
            </VStack>
          ),
          project: task.projectName,
          assignee: task.assigneeName ?? t("common.unassigned"),
          status: (
            <HStack gap={1} wrap="wrap">
              <StatusBadge status={task.status} />
              {task.overdue ? <StatusBadge status="overdue" /> : null}
            </HStack>
          ),
          due: formatDate(task.dueDate, locale),
          progress: `${task.completionPct}%`,
        },
      }))}
    />
  );
}
