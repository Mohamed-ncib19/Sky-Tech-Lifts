"use client";

import type { ReactNode } from "react";
import type { Area } from "@/domain/areas";
import { dueLabel } from "@/domain/task-order";
import { usePreferences } from "@/i18n/client";
import type { Locale } from "@/i18n/types";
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
// `compact`: tighter rows, title and detail on one line each (the overview).
export function AttentionList({ items, compact = false }: { items: AttentionItem[]; compact?: boolean }) {
  const { t } = usePreferences();
  return (
    <List hasDividers density={compact ? "compact" : "spacious"} edge="flush" aria-label={t("dash.needsYou")}>
      {items.map((item) => (
        <ListItem
          key={item.key}
          href={item.href}
          align="start"
          startContent={<Glyph {...ATTENTION_ICON[item.kind]} />}
          label={<Text weight="semibold" className={compact ? "line-clamp-1" : undefined}>{item.title}</Text>}
          description={
            compact ? (
              <Text type="supporting" color="secondary" className="line-clamp-1">
                {item.detail}
              </Text>
            ) : (
              item.detail
            )
          }
          endContent={<RowAction label={item.action} />}
        />
      ))}
    </List>
  );
}

type TaskRow = Awaited<ReturnType<typeof listMyTasks>>[number];

// When the deadline is, in words; red once it has passed.
export function DueToken({ date, overdue, locale }: { date: Date | null; overdue: boolean; locale?: Locale }) {
  const prefs = usePreferences();
  const activeLocale = locale ?? prefs.locale;
  const label = dueLabel(date, startOfToday(), activeLocale);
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
  const { t } = usePreferences();
  return (
    <List hasDividers density="spacious" edge="flush" aria-label={label}>
      {tasks.map((task) => {
        const where = [
          showProject ? task.projectName : null,
          showAssignee ? (task.assigneeName ?? t("common.unassigned")) : null,
          task.requiredForCompletion ? t("tasks.neededToFinish") : null,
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
                    {where.join(" · ")}
                  </Text>
                ) : null}
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusBadge status={task.status} />
                  {task.status === "completed" ? null : <DueToken date={task.dueDate} overdue={task.overdue} />}
                  {task.completionPct > 0 && task.status !== "completed" ? (
                    <Text type="supporting" color="secondary" className="tabular-nums">
                      {task.completionPct}%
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
  compact = false,
}: {
  label: string;
  rows: { id: string; href?: string; title: ReactNode; detail?: ReactNode; end?: ReactNode; start?: ReactNode }[];
  // "compact": tighter rows, for a short list inside a dashboard-like panel.
  compact?: boolean;
}) {
  return (
    <List hasDividers density={compact ? "compact" : "spacious"} edge="flush" aria-label={label}>
      {rows.map((row) => (
        <ListItem
          key={row.id}
          href={row.href}
          align={row.start ? "center" : "start"}
          startContent={row.start}
          label={typeof row.title === "string" ? <Text weight="semibold">{row.title}</Text> : row.title}
          description={row.detail}
          endContent={row.end ?? (row.href ? <Glyph name="open" size="sm" /> : undefined)}
        />
      ))}
    </List>
  );
}
