"use client";

import { dataVars } from "@astryxdesign/core/theme/dataTokens.stylex";
import { HStack, Heading, Link, ProgressBar, StatusDot, Text, VStack } from "./ds";

export type BreakdownSlice = {
  key: string;
  label: string;
  value: number;
  tone: "blue" | "green" | "orange" | "red" | "purple" | "gray";
  // The list behind the slice: its legend line becomes a link.
  href?: string;
};

const DATA_COLOR: Record<BreakdownSlice["tone"], string> = {
  blue: dataVars["--color-data-categorical-blue"],
  green: dataVars["--color-data-categorical-green"],
  orange: dataVars["--color-data-categorical-orange"],
  red: dataVars["--color-data-categorical-red"],
  purple: dataVars["--color-data-categorical-purple"],
  gray: dataVars["--color-data-neutral"],
};

const DOT_TONE: Record<BreakdownSlice["tone"], "accent" | "success" | "warning" | "error" | "neutral"> = {
  blue: "accent",
  green: "success",
  orange: "warning",
  red: "error",
  purple: "accent",
  gray: "neutral",
};

const PROGRESS_TONE: Record<BreakdownSlice["tone"], "accent" | "success" | "warning" | "error" | "neutral"> = {
  blue: "accent",
  green: "success",
  orange: "warning",
  red: "error",
  purple: "accent",
  gray: "neutral",
};

// Clean SVG donut chart using Astryx dataVars tokens (works in both Light & Dark mode).
export function DonutBreakdown({
  label,
  centerValue,
  centerLabel,
  slices,
  emptyLabel,
  size = "md",
}: {
  label: string;
  centerValue: string | number;
  centerLabel: string;
  slices: BreakdownSlice[];
  emptyLabel: string;
  // "sm": a smaller ring with a narrower legend, so both fit side by side in a
  // third of the screen.
  size?: "md" | "sm";
}) {
  const box = size === "sm" ? 112 : 132;
  const nonZero = slices.filter((slice) => slice.value > 0);
  const total = nonZero.reduce((sum, slice) => sum + slice.value, 0);

  if (total === 0) {
    return (
      <Text type="supporting" color="secondary">
        {emptyLabel}
      </Text>
    );
  }

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const segments = nonZero.reduce<{ slice: BreakdownSlice; dash: number; offset: number }[]>((acc, slice) => {
    const previous = acc.reduce((sum, item) => sum + item.dash, 0);
    const dash = (slice.value / total) * circumference;
    acc.push({ slice, dash, offset: -previous });
    return acc;
  }, []);

  return (
    <HStack gap={size === "sm" ? 4 : 5} vAlign="center" wrap="wrap">
      <svg width={box} height={box} viewBox="0 0 132 132" role="img" aria-label={label}>
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={dataVars["--color-data-gray-2"]}
          strokeWidth="13"
        />
        {segments.map(({ slice, dash, offset }) => (
          <circle
            key={slice.key}
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke={DATA_COLOR[slice.tone]}
            strokeWidth="13"
            strokeDasharray={`${nonZero.length > 1 ? Math.max(0.5, dash - 2) : dash} ${circumference}`}
            strokeDashoffset={offset}
            transform="rotate(-90 66 66)"
          />
        ))}
        <text
          x="66"
          y="66"
          textAnchor="middle"
          fill="var(--color-text-primary)"
          fontSize="24"
          fontWeight="600"
          fontFamily="var(--font-family-heading)">
          {centerValue}
        </text>
        <text
          x="66"
          y="84"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="11"
          fontFamily="var(--font-family-body)">
          {centerLabel}
        </text>
      </svg>

      <VStack gap={2} className={size === "sm" ? "flex-1 min-w-32" : "flex-1 min-w-48"}>
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <HStack key={slice.key} hAlign="between" vAlign="center" gap={3}>
              <HStack gap={2} vAlign="center">
                {/* The swatch in the slice's own colour: the legend matches the ring. */}
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                  <circle cx="5" cy="5" r="5" fill={DATA_COLOR[slice.tone]} />
                </svg>
                {slice.href ? (
                  <Link href={slice.href}>
                    <Text type="supporting">{slice.label}</Text>
                  </Link>
                ) : (
                  <Text type="supporting">{slice.label}</Text>
                )}
              </HStack>
              <Text type="supporting" color="secondary" weight="semibold" className="tabular-nums">
                {slice.value} ({pct}%)
              </Text>
            </HStack>
          );
        })}
      </VStack>
    </HStack>
  );
}

// Horizontal distribution bars backed by Astryx ProgressBar (zero raw div/span).
export function HorizontalDistribution({
  items,
  emptyLabel,
}: {
  items: BreakdownSlice[];
  emptyLabel: string;
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(1, ...items.map((item) => item.value));

  if (total === 0) {
    return (
      <Text type="supporting" color="secondary">
        {emptyLabel}
      </Text>
    );
  }

  return (
    <VStack gap={3}>
      {items.map((item) => (
        <VStack key={item.key} gap={1}>
          <HStack hAlign="between" vAlign="center" gap={2}>
            {item.href ? (
              <Link href={item.href}>
                <Text type="supporting" weight="medium">
                  {item.label}
                </Text>
              </Link>
            ) : (
              <Text type="supporting" weight="medium">
                {item.label}
              </Text>
            )}
            <Text type="supporting" color="secondary" weight="semibold" className="tabular-nums">
              {item.value}
            </Text>
          </HStack>
          <ProgressBar
            label={item.label}
            isLabelHidden
            value={item.value}
            max={max}
            variant={PROGRESS_TONE[item.tone]}
          />
        </VStack>
      ))}
    </VStack>
  );
}

// Stacked single-bar health summary (for elevator fleet status, etc.).
export function StackedHealthBar({
  label,
  slices,
}: {
  label: string;
  slices: BreakdownSlice[];
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total === 0) return null;

  const width = 320;
  const rects = slices
    .filter((s) => s.value > 0)
    .reduce<{ slice: BreakdownSlice; x: number; segW: number }[]>((acc, slice) => {
      const x = acc.reduce((sum, item) => sum + item.segW, 0);
      const segW = (slice.value / total) * width;
      acc.push({ slice, x, segW });
      return acc;
    }, []);

  return (
    <VStack gap={2}>
      <svg width="100%" height="12" viewBox={`0 0 ${width} 12`} preserveAspectRatio="none" role="img" aria-label={label}>
        <rect x="0" y="0" width={width} height="12" rx="6" fill={dataVars["--color-data-gray-2"]} />
        {rects.map(({ slice, x, segW }) => (
          <rect key={slice.key} x={x} y="0" width={Math.max(2, segW)} height="12" fill={DATA_COLOR[slice.tone]} />
        ))}
      </svg>
      <HStack gap={4} wrap="wrap">
        {slices
          .filter((s) => s.value > 0)
          .map((slice) => (
            <HStack key={slice.key} gap={1.5} vAlign="center">
              <StatusDot variant={DOT_TONE[slice.tone]} label={slice.label} />
              <Text type="supporting" color="secondary" className="tabular-nums">
                {slice.label}: {slice.value}
              </Text>
            </HStack>
          ))}
      </HStack>
    </VStack>
  );
}

// Financial comparison widget showing collection rate & bar breakdown.
export function FinancePulseChart({
  invoicedLabel,
  collectedLabel,
  outstandingLabel,
  expensesLabel,
  collectionRateLabel,
  invoicedText,
  collectedText,
  outstandingText,
  expensesText,
  invoicedNum,
  collectedNum,
  outstandingNum,
  expensesNum,
}: {
  invoicedLabel: string;
  collectedLabel: string;
  outstandingLabel: string;
  expensesLabel: string;
  collectionRateLabel: string;
  invoicedText: string;
  collectedText: string;
  outstandingText: string;
  expensesText: string;
  invoicedNum: number;
  collectedNum: number;
  outstandingNum: number;
  expensesNum: number;
}) {
  const max = Math.max(1, invoicedNum, collectedNum, outstandingNum, expensesNum);
  const pct = invoicedNum > 0 ? Math.min(100, Math.round((collectedNum / invoicedNum) * 100)) : 0;

  const rows: { key: string; label: string; text: string; val: number; variant: "accent" | "success" | "warning" | "error" }[] = [
    { key: "invoiced", label: invoicedLabel, text: invoicedText, val: invoicedNum, variant: "accent" },
    { key: "collected", label: collectedLabel, text: collectedText, val: collectedNum, variant: "success" },
    { key: "outstanding", label: outstandingLabel, text: outstandingText, val: outstandingNum, variant: "warning" },
    { key: "expenses", label: expensesLabel, text: expensesText, val: expensesNum, variant: "error" },
  ];

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" gap={2}>
        <Text type="supporting" color="secondary">
          {collectionRateLabel}
        </Text>
        <Heading level={3} accessibilityLevel={4} className="tabular-nums">
          {pct}%
        </Heading>
      </HStack>
      <ProgressBar label={collectionRateLabel} isLabelHidden value={pct} max={100} variant="success" />
      <VStack gap={2}>
        {rows.map((row) => (
          <VStack key={row.key} gap={1}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Text type="supporting" color="secondary">
                {row.label}
              </Text>
              <Text type="supporting" weight="semibold" className="tabular-nums">
                {row.text}
              </Text>
            </HStack>
            <ProgressBar label={row.label} isLabelHidden value={row.val} max={max} variant={row.variant} />
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}
