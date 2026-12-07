"use client";

import type { ReactNode } from "react";
import { usePreferences } from "@/i18n/client";
import { Button, Card, ClickableCard, EmptyState as DsEmptyState, HStack, Heading, StatusDot, Text, VStack } from "./ds";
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
}: {
  label: string;
  value: number | string;
  note?: string;
  href?: string;
  icon?: IconKey;
  tone?: KpiTone;
}) {
  const { t } = usePreferences();
  const body = (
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
      <Heading level={2} accessibilityLevel={3} className="tabular-nums">
        {value}
      </Heading>
      {note ? (
        <Text type="supporting" color={tone === "error" || tone === "warning" ? "primary" : "secondary"}>
          {note}
        </Text>
      ) : null}
    </VStack>
  );

  if (href) {
    return (
      <ClickableCard label={t("dash.kpi.openLabel", { label })} href={href} elevation="low" padding={4}>
        {body}
      </ClickableCard>
    );
  }

  return (
    <Card elevation="low" padding={4}>
      {body}
    </Card>
  );
}

// A titled block of content. Tables and lists go in one panel each.
// `isRegion` names the block for assistive technology when a page repeats the same kind of block.
export function Panel({
  title,
  subtitle,
  actions,
  children,
  isRegion,
  regionLabel,
  variant = "default",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  isRegion?: boolean;
  // The region's name when the visible title changes (a count in it).
  regionLabel?: string;
  variant?: "default" | "muted";
}) {
  return (
    <Card
      variant={variant}
      elevation="low"
      padding={4}
      role={isRegion ? "region" : undefined}
      aria-label={isRegion ? (regionLabel ?? title) : undefined}>
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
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
