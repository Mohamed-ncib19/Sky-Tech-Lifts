import type { ReactNode } from "react";
import type { Area } from "@/domain/areas";
import { dueLabel } from "@/domain/task-order";
import type { AttentionItem, AttentionKind } from "@/modules/dashboard";
import type { listMyTasks } from "@/modules/tasks";
import { HStack, List, ListItem, Text, Token, VStack } from "./ds";
import { Glyph, type IconKey } from "./icons";
import { StatusBadge } from "./status-badge";

// Lists of work, as rows a thumb can hit: the whole row opens the record.
// Used on dashboards and everywhere in the field area, where a table would
// scroll sideways on a phone.

const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

const ATTENTION_ICON: Record<AttentionKind, { name: IconKey; color: "accent" | "warning" | "error" }> = {
  maintenance_request: { name: "maintenance", color: "warning" },
  maintenance_report: { name: "review", color: "warning" },
  maintenance_to_schedule: { name: "today", color: "accent" },
  maintenance_to_assign: { name: "person", color: "warning" },
  completion_review: { name: "review", color: "accent" },
  task_review: { name: "review", color: "accent" },
  task_blocked: { name: "blocked", color: "error" },
  task_unassigned: { name: "person", color: "warning" },
  project_without_chief: { name: "person", color: "warning" },
  project_late: { name: "problem", color: "error" },
};

// The word at the end of a row that says what opening it does.
function RowAction({ label }: { label: string }) {
  return (
    <HStack gap={1} vAlign="center">
      <Text color="accent" weight="semibold">
        {label}
      </Text>
      <Glyph name="open" color="accent" size="sm" />
    </HStack>
  );
}

// "Needs you": one row per decision, each leading to the screen where it is taken.
export function AttentionList({ items }: { items: AttentionItem[] }) {
  return (
    <List hasDividers density="spacious" edge="flush" aria-label="Needs you">
      {items.map((item) => (
        <ListItem
          key={item.key}
          href={item.href}
          align="start"
          startContent={<Glyph {...ATTENTION_ICON[item.kind]} />}
          label={<Text weight="semibold">{item.title}</Text>}
          description={item.detail}
          endContent={<RowAction label={item.action} />}
        />
      ))}
    </List>
  );
}

type TaskRow = Awaited<ReturnType<typeof listMyTasks>>[number];

// When the deadline is, in words; red once it has passed.
export function DueToken({ date, overdue }: { date: Date | null; overdue: boolean }) {
  const label = dueLabel(date, startOfToday());
  return overdue ? (
    <Token label={label} color="red" size="sm" />
  ) : (
    <Text type="supporting" color="secondary">
      {label}
    </Text>
  );
}

// Tasks as rows: title, where, state and deadline, progress.
export function TaskRows({
  label,
  tasks,
  area,
  showProject = true,
  showAssignee = false,
}: {
  label: string;
  tasks: TaskRow[];
  area: Area;
  showProject?: boolean;
  showAssignee?: boolean;
}) {
  return (
    <List hasDividers density="spacious" edge="flush" aria-label={label}>
      {tasks.map((task) => {
        const where = [
          showProject ? task.projectName : null,
          showAssignee ? (task.assigneeName ?? "Nobody yet") : null,
          task.requiredForCompletion ? "needed to finish the project" : null,
        ].filter(Boolean);
        return (
          <ListItem
            key={task.id}
            href={`/${area}/tasks/${task.id}`}
            align="start"
            label={<Text weight="semibold">{task.title}</Text>}
            description={
              <VStack gap={1}>
                {where.length > 0 ? (
                  <Text type="supporting" color="secondary">
                    {where.join(", ")}
                  </Text>
                ) : null}
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={task.status} />
                  {task.status === "completed" ? null : <DueToken date={task.dueDate} overdue={task.overdue} />}
                  {task.completionPct > 0 && task.status !== "completed" ? (
                    <Text type="supporting" color="secondary">
                      {task.completionPct} %
                    </Text>
                  ) : null}
                </HStack>
              </VStack>
            }
            endContent={<Glyph name="open" size="sm" />}
          />
        );
      })}
    </List>
  );
}

// Generic rows for a short record list on a phone (projects, team, history).
export function RecordRows({
  label,
  rows,
}: {
  label: string;
  rows: { id: string; href?: string; title: ReactNode; detail?: ReactNode; end?: ReactNode }[];
}) {
  return (
    <List hasDividers density="spacious" edge="flush" aria-label={label}>
      {rows.map((row) => (
        <ListItem
          key={row.id}
          href={row.href}
          align="start"
          label={typeof row.title === "string" ? <Text weight="semibold">{row.title}</Text> : row.title}
          description={row.detail}
          endContent={row.end ?? (row.href ? <Glyph name="open" size="sm" /> : undefined)}
        />
      ))}
    </List>
  );
}
