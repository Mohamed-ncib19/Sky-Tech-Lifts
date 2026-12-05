import type { Area } from "@/domain/areas";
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
  return (
    <DataTable
      label={label}
      columns={[
        { key: "task", header: "Task", minWidth: 200, grow: 2 },
        ...(showProject ? [{ key: "project", header: "Project", minWidth: 160 }] : []),
        ...(showAssignee ? [{ key: "assignee", header: "Assigned to", minWidth: 150 }] : []),
        { key: "status", header: "Status", minWidth: 170 },
        { key: "due", header: "Due", minWidth: 120 },
        { key: "progress", header: "Progress", minWidth: 90, align: "end" as const },
      ]}
      rows={tasks.map((task) => ({
        id: task.id,
        cells: {
          task: (
            <VStack gap={0}>
              <Link href={`/${area}/tasks/${task.id}`}>{task.title}</Link>
              <Text type="supporting" color="secondary">
                {task.requiredForCompletion ? `${task.reference}, needed to finish the project` : task.reference}
              </Text>
            </VStack>
          ),
          project: task.projectName,
          assignee: task.assigneeName ?? "Nobody yet",
          status: (
            <HStack gap={1} wrap="wrap">
              <StatusBadge status={task.status} />
              {task.overdue ? <StatusBadge status="overdue" /> : null}
            </HStack>
          ),
          due: formatDate(task.dueDate),
          progress: `${task.completionPct} %`,
        },
      }))}
    />
  );
}
