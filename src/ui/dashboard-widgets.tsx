"use client";

// Pieces of the "Today" board in its dashboard look: a tinted circle behind
// an icon, the change against the previous period, projects as rows with
// their progress, and an agenda of the tasks due next. Plain SVG and Astryx
// components on data and text tokens, so light and dark themes both hold.

import { dataVars } from "@astryxdesign/core/theme/dataTokens.stylex";
import { useId } from "react";
import { dueLabel } from "@/domain/task-order";
import { usePreferences } from "@/i18n/client";
import type { listMyTasks } from "@/modules/tasks";
import { Avatar, HStack, List, ListItem, ProgressBar, Text, Token, VStack } from "./ds";
import { formatDateTime } from "./format";
import { ICONS, type IconKey } from "./icons";
import { StatusBadge } from "./status-badge";

export const DISC = {
  blue: dataVars["--color-data-categorical-blue"],
  teal: dataVars["--color-data-categorical-teal"],
  orange: dataVars["--color-data-categorical-orange"],
  red: dataVars["--color-data-categorical-red"],
  green: dataVars["--color-data-categorical-green"],
  purple: dataVars["--color-data-categorical-purple"],
} as const;
export type DiscColor = keyof typeof DISC;

// An icon on a circle (or a rounded tile) of its colour: tinted, or `solid`
// (the colour as a soft gradient, the icon in the card's own surface colour).
// Decorative: what it stands for is always written next to it.
export function IconDisc({
  icon,
  color,
  size = 44,
  solid = false,
  shape = "circle",
}: {
  icon: IconKey;
  color: DiscColor;
  size?: number;
  solid?: boolean;
  shape?: "circle" | "tile";
}) {
  const IconShape = ICONS[icon];
  const shade = `disc-${useId().replace(/:/g, "")}`;
  const glyph = Math.round(size * (shape === "tile" ? 0.42 : 0.46));
  const offset = (size - glyph) / 2;
  const fill = solid ? `url(#${shade})` : DISC[color];
  const opacity = solid ? undefined : "0.14";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
      {solid ? (
        <defs>
          <linearGradient id={shade} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={DISC[color]} stopOpacity="0.72" />
            <stop offset="1" stopColor={DISC[color]} stopOpacity="1" />
          </linearGradient>
        </defs>
      ) : null}
      {shape === "tile" ? (
        <rect width={size} height={size} rx={Math.round(size * 0.22)} fill={fill} fillOpacity={opacity} />
      ) : (
        <circle cx={size / 2} cy={size / 2} r={size / 2} fill={fill} fillOpacity={opacity} />
      )}
      <IconShape x={offset} y={offset} width={glyph} height={glyph} color={solid ? "var(--color-background-card)" : DISC[color]} strokeWidth={2} />
    </svg>
  );
}

// "▲ 12 %" against the previous period, green when the move is good news and
// red when it is not (more requests is bad news, more money collected good).
// `compact` shows the chip alone (the period is still read out by screen
// readers), for the corner of a headline card.
export function TrendChip({
  current,
  previous,
  goodWhen,
  period,
  compact = false,
}: {
  current: number;
  previous: number;
  goodWhen: "up" | "down";
  period: string;
  compact?: boolean;
}) {
  const { t } = usePreferences();
  if (previous <= 0 && current <= 0) return null;
  if (compact) {
    const change = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
    const good = change === null || change === 0 ? null : change > 0 === (goodWhen === "up");
    const label = change === null ? t("dash.trend.new") : change === 0 ? t("dash.trend.flat") : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`;
    return (
      <HStack gap={0} vAlign="center">
        <Token label={label} color={change === null ? "blue" : good === null ? "gray" : good ? "green" : "red"} size="sm" />
        <Text className="sr-only">{period}</Text>
      </HStack>
    );
  }
  if (previous <= 0) {
    return (
      <HStack gap={1.5} vAlign="center" wrap="wrap">
        <Token label={t("dash.trend.new")} color="blue" size="sm" />
        <Text type="supporting" color="secondary">
          {period}
        </Text>
      </HStack>
    );
  }
  const change = Math.round(((current - previous) / previous) * 100);
  const up = change > 0;
  const good = change === 0 ? null : up === (goodWhen === "up");
  const label = change === 0 ? t("dash.trend.flat") : `${up ? "▲" : "▼"} ${Math.abs(change)}%`;
  return (
    <HStack gap={1.5} vAlign="center" wrap="wrap">
      <Token label={label} color={good === null ? "gray" : good ? "green" : "red"} size="sm" />
      <Text type="supporting" color="secondary">
        {period}
      </Text>
    </HStack>
  );
}

export type ProjectLine = {
  id: string;
  name: string;
  detail: string;
  completed: number;
  total: number;
  due: string;
  late: boolean;
  // Where the project stands, as a pill at the end of its row.
  state: { label: string; color: "blue" | "green" | "red" | "orange" | "gray" };
};

const PROJECT_COLORS: DiscColor[] = ["blue", "teal", "purple", "orange", "green"];

// Projects under way, compact: a coloured tile, the name, where it is and
// when it is due on one line, the share of its tasks done as a bar with its
// percentage, and where it stands as a pill.
export function ProjectProgressRows({ label, projects }: { label: string; projects: ProjectLine[] }) {
  const { t } = usePreferences();
  return (
    <List hasDividers density="compact" edge="flush" aria-label={label}>
      {projects.map((project, i) => {
        const pct = project.total > 0 ? Math.round((project.completed / project.total) * 100) : 0;
        return (
          <ListItem
            key={project.id}
            href={`/admin/projects/${project.id}`}
            align="center"
            startContent={<IconDisc icon="buildings" color={project.late ? "red" : PROJECT_COLORS[i % PROJECT_COLORS.length]} size={44} solid shape="tile" />}
            label={<Text weight="semibold" className="line-clamp-1">{project.name}</Text>}
            description={
              <VStack gap={1}>
                <Text type="supporting" color={project.late ? "primary" : "secondary"} className="line-clamp-1">
                  {[project.detail, project.due].filter(Boolean).join(" · ")}
                </Text>
                <HStack gap={3} vAlign="center">
                  <VStack gap={0} className="flex-1 min-w-0">
                    <ProgressBar
                      label={project.total > 0 ? t("task.doneOf", { completed: project.completed, total: project.total }) : t("task.noTasks")}
                      isLabelHidden
                      value={project.completed}
                      max={Math.max(project.total, 1)}
                      variant={project.late ? "error" : pct === 100 ? "success" : "accent"}
                    />
                  </VStack>
                  <Text type="supporting" weight="semibold" className="tabular-nums">
                    {`${pct}%`}
                  </Text>
                </HStack>
              </VStack>
            }
            endContent={<Token label={project.state.label} color={project.state.color} size="sm" />}
          />
        );
      })}
    </List>
  );
}

type TaskRow = Awaited<ReturnType<typeof listMyTasks>>[number];

const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

// The tasks due next as a timeline: a dot on the line and a tile, the task,
// where and who, the day it is due, its state at the end.
export function TaskAgenda({ label, tasks, showAssignee = true }: { label: string; tasks: TaskRow[]; showAssignee?: boolean }) {
  const { locale, t } = usePreferences();
  const day = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <List density="compact" edge="flush" aria-label={label}>
      {tasks.map((task) => {
        const where = [task.projectName, showAssignee ? (task.assigneeName ?? t("common.unassigned")) : null].filter(Boolean).join(" · ");
        const color: DiscColor = task.overdue ? "red" : task.status === "blocked" ? "orange" : "blue";
        return (
          <ListItem
            key={task.id}
            href={`/admin/tasks/${task.id}`}
            align="start"
            startContent={
              <HStack gap={2} vAlign="center">
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                  <circle cx="5" cy="5" r="4" fill={DISC[color]} stroke="var(--color-background-card)" strokeWidth="1.5" />
                </svg>
                <IconDisc icon="tasks" color={color} size={32} />
              </HStack>
            }
            label={<Text weight="semibold" className="line-clamp-1">{task.title}</Text>}
            description={
              <Text type="supporting" color={task.overdue ? "primary" : "secondary"} className="line-clamp-1">
                {[task.dueDate ? day.format(task.dueDate).replace(".", "") : null, dueLabel(task.dueDate, startOfToday(), locale), where].filter(Boolean).join(" · ")}
              </Text>
            }
            endContent={<StatusBadge status={task.status} />}
          />
        );
      })}
    </List>
  );
}

// `ago` ("3 h ago") is worked out by the server, so both renders agree.
export type ActivityItem = { id: string; at: Date; actorName: string | null; text: string; project?: { id: string; name: string } | null; ago?: string };

// The activity feed with who did it as a face (their initials), what, and when.
export function ActivityFeed({ label, lines }: { label: string; lines: ActivityItem[] }) {
  const { locale, t } = usePreferences();
  return (
    <List hasDividers density="compact" edge="flush" aria-label={label}>
      {lines.map((line) => (
        <ListItem
          key={line.id}
          href={line.project ? `/admin/projects/${line.project.id}` : undefined}
          align="start"
          startContent={<Avatar name={line.actorName ?? t("common.system")} size="sm" tooltip={false} />}
          label={<Text className="line-clamp-1">{line.text}</Text>}
          description={
            <Text type="supporting" color="secondary" className="line-clamp-1">
              {[line.actorName ?? t("common.system"), line.ago ? null : formatDateTime(line.at, locale), line.project?.name].filter(Boolean).join(" · ")}
            </Text>
          }
          endContent={
            line.ago ? (
              <Text type="supporting" color="secondary" className="whitespace-nowrap">
                {line.ago}
              </Text>
            ) : undefined
          }
        />
      ))}
    </List>
  );
}
