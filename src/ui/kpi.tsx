import type { ReactNode } from "react";
import { Button, Card, EmptyState as DsEmptyState, HStack, Heading, Link, Text, VStack } from "./ds";

// One figure with its label. The value always comes from a service, never from
// the page. `note` adds context (for example how many are delayed).
export function KpiCard({
  label,
  value,
  note,
  href,
}: {
  label: string;
  value: number | string;
  note?: string;
  href?: string;
}) {
  return (
    <Card>
      <VStack gap={1} role="group" aria-label={label}>
        <Text type="supporting" color="secondary">
          {label}
        </Text>
        <Heading level={2} accessibilityLevel={3}>
          {value}
        </Heading>
        {note ? (
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        ) : null}
        {href ? (
          <Link href={href} type="supporting">
            Open {label.toLowerCase()}
          </Link>
        ) : null}
      </VStack>
    </Card>
  );
}

// A titled block of content. Tables and lists go in one panel each.
// `isRegion` names the block for assistive technology when a page repeats the same kind of block.
export function Panel({
  title,
  actions,
  children,
  isRegion,
  regionLabel,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  isRegion?: boolean;
  // The region's name when the visible title changes (a count in it).
  regionLabel?: string;
}) {
  return (
    <Card role={isRegion ? "region" : undefined} aria-label={isRegion ? (regionLabel ?? title) : undefined}>
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
          <Heading level={3} accessibilityLevel={2}>
            {title}
          </Heading>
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
