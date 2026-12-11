"use client";

import type { ReactNode } from "react";
import { usePreferences } from "@/i18n/client";
import { Button, Card, ClickableCard, EmptyState as DsEmptyState, HStack, Heading, StatusDot, Text, VStack } from "./ds";
import { Sparkline } from "./dashboard-charts";
import { DISC, IconDisc, type DiscColor } from "./dashboard-widgets";
import { Glyph, type IconKey } from "./icons";

export type KpiTone = "default" | "accent" | "success" | "warning" | "error";

const DOT_VARIANT: Record<Exclude<KpiTone, "default">, "accent" | "success" | "warning" | "error"> = {
  accent: "accent",
  success: "success",
  warning: "warning",
  error: "error",
};

// One figure with its label, optional icon, semantic tone, and click-through link.
export function KpiCard({
  label,
  value,
  note,
  href,
  icon,
  tone = "default",
  trend,
  footer,
  disc,
  change,
}: {
  label: string;
  value: number | string;
  note?: string;
  href?: string;
  icon?: IconKey;
  tone?: KpiTone;
  // A short history (oldest first, current period last), drawn as a sparkline.
  trend?: { values: number[]; label: string };
  // A meter or a short line under the note.
  footer?: ReactNode;
  // The dashboard look: the icon on a tinted circle of this colour, beside
  // the label and the figure.
  disc?: DiscColor;
  // The move against the previous period (a TrendChip).
  change?: ReactNode;
}) {
  const { t } = usePreferences();
  const body = disc && icon ? (
    <VStack gap={2} role="group" aria-label={label}>
      <HStack gap={3} vAlign="center">
        <IconDisc icon={icon} color={disc} size={48} solid />
        <VStack gap={0} className="flex-1 min-w-0">
          {/* A long figure (an amount with its currency) one size down, on one line. */}
          <Heading level={String(value).length > 9 ? 3 : 2} accessibilityLevel={3} className="tabular-nums whitespace-nowrap">
            {value}
          </Heading>
          <Text type="supporting" color="secondary" weight="medium">
            {label}
          </Text>
        </VStack>
        {change}
      </HStack>
      {/* The note and the sparkline share one line, so the card stays short. */}
      {note || trend ? (
        <HStack gap={3} vAlign="end">
          {note ? (
            <HStack gap={1.5} vAlign="center" className="shrink-0 pb-1">
              {tone !== "default" ? <StatusDot variant={DOT_VARIANT[tone]} label={label} /> : null}
              <Text type="supporting" color={tone === "error" || tone === "warning" ? "primary" : "secondary"}>
                {note}
              </Text>
            </HStack>
          ) : null}
          {trend ? (
            <VStack gap={0} className="flex-1 min-w-0">
              <Sparkline values={trend.values} label={trend.label} color={DISC[disc]} height={30} />
            </VStack>
          ) : null}
        </HStack>
      ) : null}
      {footer}
    </VStack>
  ) : (
    <VStack gap={2} role="group" aria-label={label}>
      <HStack hAlign="between" vAlign="center" gap={2}>
        <HStack gap={1.5} vAlign="center">
          {tone !== "default" ? <StatusDot variant={DOT_VARIANT[tone]} label={label} /> : null}
          <Text type="supporting" color="secondary" weight="medium">
            {label}
          </Text>
        </HStack>
        {icon ? <Glyph name={icon} color={tone === "default" ? "secondary" : tone} size="sm" /> : null}
      </HStack>
      <Heading level={2} accessibilityLevel={3}>
        {value}
      </Heading>
      {note ? (
        <Text type="supporting" color={tone === "error" || tone === "warning" ? "primary" : "secondary"}>
          {note}
        </Text>
      ) : null}
      {trend ? <Sparkline values={trend.values} label={trend.label} /> : null}
      {footer}
    </VStack>
  );

  if (href) {
    return (
      <ClickableCard label={t("dash.kpi.openLabel", { label })} href={href} padding={4}>
        {body}
      </ClickableCard>
    );
  }

  return (
    <Card padding={4}>
      {body}
    </Card>
  );
}

// A titled region of a page: one flat frame (hairline border, container
// radius, no shadow: shadows belong to layers that float). Never nest Panels.
// `flush` lets a table or a list run to the frame's edges under the header.
// `isRegion` names the block for assistive technology when a page repeats the same kind of block.
export function Panel({
  title,
  subtitle,
  actions,
  children,
  isRegion,
  regionLabel,
  variant = "default",
  flush = false,
  dense = false,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  isRegion?: boolean;
  // The region's name when the visible title changes (a count in it).
  regionLabel?: string;
  variant?: "default" | "muted";
  flush?: boolean;
  // Less room between the title and the content (the one-screen overview).
  dense?: boolean;
}) {
  return (
    <Card
      variant={variant}
      padding={flush ? 0 : 4}
      role={isRegion ? "region" : undefined}
      aria-label={isRegion ? (regionLabel ?? title) : undefined}
      className={flush ? "tabular-nums" : undefined}>
      <VStack gap={flush ? 0 : dense ? 2 : 4}>
        <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap" padding={flush ? 4 : 0}>
          <VStack gap={0}>
            <Heading level={3} accessibilityLevel={2}>
              {title}
            </Heading>
            {subtitle ? (
              <Text type="supporting" color="secondary">
                {subtitle}
              </Text>
            ) : null}
          </VStack>
          {actions}
        </HStack>
        {children}
      </VStack>
    </Card>
  );
}

// What to show when there is nothing yet: say so, and offer the next step.
export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  compact,
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  compact?: boolean;
}) {
  return (
    <DsEmptyState
      title={title}
      description={description}
      isCompact={compact}
      actions={actionLabel && actionHref ? <Button label={actionLabel} href={actionHref} variant="primary" /> : undefined}
    />
  );
}
