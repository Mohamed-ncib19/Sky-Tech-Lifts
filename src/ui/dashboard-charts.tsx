"use client";

// Charts of the operations dashboard (docs/PAGE_BY_PAGE_REDESIGN.md, /admin).
// Plain SVG on Astryx data tokens, so they follow the light and dark themes:
// - thin marks (columns at most 24px wide, 2px lines), 4px rounded data ends,
//   square at the baseline; a 2px surface gap between touching marks;
// - hairline, recessive gridlines; text always in text tokens, never the
//   series colour; a legend for two series or more;
// - a hover and keyboard tooltip on every mark, and a table view of the data.
// Series colours were checked with the dataviz palette validator (lightness,
// chroma, colour-blind separation, contrast) in light and dark mode.

import { dataVars } from "@astryxdesign/core/theme/dataTokens.stylex";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePreferences } from "@/i18n/client";
import { DataTable } from "./data-table";
import { HStack, Link, SegmentedControl, SegmentedControlItem, Text, VStack } from "./ds";

export const SERIES = {
  blue: dataVars["--color-data-categorical-blue"],
  teal: dataVars["--color-data-categorical-teal"],
  orange: dataVars["--color-data-categorical-orange"],
  red: dataVars["--color-data-categorical-red"],
  green: dataVars["--color-data-categorical-green"],
  neutral: dataVars["--color-data-neutral"],
  // Severity steps, for ordered lateness (receivables aging).
  sev0: dataVars["--color-data-gray-3"],
  sev1: dataVars["--color-data-yellow-4"],
  sev2: dataVars["--color-data-orange-4"],
  sev3: dataVars["--color-data-red-4"],
} as const;
export type SeriesColor = keyof typeof SERIES;
// Fills light enough that a label inside them is set in near-black, not white.
const LIGHT_FILLS = new Set<SeriesColor>(["sev0", "sev1", "neutral"]);

const INK = "var(--color-text-primary)";
const INK_2 = "var(--color-text-secondary)";
const GRID = "var(--color-border)";
const SURFACE = "var(--color-background-card)";
const POPOVER = "var(--color-background-popover)";
const HOVER = "var(--color-background-muted)";
const FONT = "var(--font-family-body)";

// The rendered width of an SVG that fills its container.
function useWidth(fallback: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(120, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// A column with a 4px rounded top and a square foot on the baseline.
function columnPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

// A clean axis maximum and its ticks (0 and three steps above).
function niceScale(max: number) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  const top = step * 4;
  return { top, ticks: [0, step, step * 2, step * 3, top] };
}

function useCompact() {
  const { locale } = usePreferences();
  const format = new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { notation: "compact", maximumFractionDigits: 1 });
  return (value: number) => format.format(value);
}

// A small key: a square swatch for columns and bars, a short line for a line series.
export function Swatch({ color, shape = "square" }: { color: SeriesColor; shape?: "square" | "line" }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      {shape === "line" ? (
        <line x1="1" y1="6" x2="11" y2="6" stroke={SERIES[color]} strokeWidth="2" strokeLinecap="round" />
      ) : (
        <rect x="1" y="1" width="10" height="10" rx="2" fill={SERIES[color]} />
      )}
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; color: SeriesColor; shape?: "square" | "line" }[] }) {
  return (
    <HStack gap={4} wrap="wrap" vAlign="center">
      {items.map((item) => (
        <HStack key={item.label} gap={1.5} vAlign="center">
          <Swatch color={item.color} shape={item.shape} />
          <Text type="supporting" color="secondary">
            {item.label}
          </Text>
        </HStack>
      ))}
    </HStack>
  );
}

// ───────────── Sparkline (stat tile trend) ─────────────

// Twelve points or so in the de-emphasis hue, the current period marked in the
// accent. No axis: the tile's figure and the accessible label carry the values.
// A smooth line through the values (each point the same height as its value;
// the curve between them never overshoots past the neighbours by much), over
// an area that fades to the baseline, the last value marked. `color` is a
// data token (the card's own colour).
export function Sparkline({ values, label, color = SERIES.blue, height = 40 }: { values: number[]; label: string; color?: string; height?: number }) {
  const [ref, width] = useWidth(200);
  const fade = `spark-${useId().replace(/:/g, "")}`;
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const step = (width - 8) / (values.length - 1);
  const points = values.map((value, i) => [4 + i * step, 5 + (height - 12) * (1 - value / max)] as const);
  // Catmull-Rom to cubic Bézier, tension 1/6.
  let line = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[Math.max(0, i - 1)];
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const [x3, y3] = points[Math.min(points.length - 1, i + 2)];
    const c1 = [x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6];
    const c2 = [x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6];
    line += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }
  const area = `${line}L${points.at(-1)![0].toFixed(1)},${height - 2}L${points[0][0].toFixed(1)},${height - 2}Z`;
  const [lastX, lastY] = points.at(-1)!;
  return (
    <svg ref={ref} width="100%" height={height} role="img" aria-label={label}>
      <title>{label}</title>
      <defs>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${fade})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lastX} cy={lastY} r="4" fill={color} stroke={SURFACE} strokeWidth="2" />
    </svg>
  );
}

// ───────────── Cash flow: columns and a line, one axis ─────────────

export type CashflowMonth = {
  key: string;
  short: string;
  long: string;
  invoiced: number;
  collected: number;
  expenses: number;
  invoicedText: string;
  collectedText: string;
  expensesText: string;
};

// Invoiced and collected as paired columns, expenses as a line, all in the same
// currency on one axis. A chart/table switch keeps every value reachable.
export function CashflowChart({ months, label }: { months: CashflowMonth[]; label: string }) {
  const { t } = usePreferences();
  const [view, setView] = useState<"chart" | "table">("chart");
  const legend = [
    { label: t("board.cash.invoiced"), color: "blue" as const },
    { label: t("board.cash.collected"), color: "teal" as const },
    { label: t("board.cash.expenses"), color: "orange" as const, shape: "line" as const },
  ];
  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" gap={3} wrap="wrap">
        <Legend items={legend} />
        <SegmentedControl label={t("board.view.label")} value={view} onChange={(value) => setView(value as "chart" | "table")} size="sm">
          <SegmentedControlItem value="chart" label={t("board.view.chart")} />
          <SegmentedControlItem value="table" label={t("board.view.table")} />
        </SegmentedControl>
      </HStack>
      {view === "chart" ? <CashflowPlot months={months} label={label} /> : <CashflowTable months={months} label={label} />}
    </VStack>
  );
}

function CashflowPlot({ months, label }: { months: CashflowMonth[]; label: string }) {
  const { t } = usePreferences();
  const compact = useCompact();
  const [ref, width] = useWidth(640);
  const [active, setActive] = useState<number | null>(null);
  const height = 260;
  const pad = { top: 12, right: 8, bottom: 28, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const { top, ticks } = niceScale(Math.max(...months.flatMap((m) => [m.invoiced, m.collected, m.expenses])));
  const y = (value: number) => pad.top + plotH * (1 - value / top);
  const band = plotW / months.length;
  const barW = Math.max(3, Math.min(24, (band - 12) / 2));
  const everyOther = band < 40;
  const center = (i: number) => pad.left + band * i + band / 2;
  const line = months.map((m, i) => `${i ? "L" : "M"}${center(i).toFixed(1)},${y(m.expenses).toFixed(1)}`).join("");

  const tip = active === null ? null : months[active];
  const tipW = 196;
  const tipH = 86;
  const tipX = active === null ? 0 : Math.min(Math.max(center(active) - tipW / 2, pad.left), width - pad.right - tipW);
  const tipY = pad.top + 2;

  return (
    <svg ref={ref} width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label} onMouseLeave={() => setActive(null)}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth="1" />
          <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill={INK_2} fontFamily={FONT} className="tabular-nums">
            {compact(tick)}
          </text>
        </g>
      ))}

      {months.map((m, i) => {
        const x0 = center(i) - barW - 1;
        const describe = `${m.long}: ${t("board.cash.invoiced")} ${m.invoicedText}, ${t("board.cash.collected")} ${m.collectedText}, ${t("board.cash.expenses")} ${m.expensesText}`;
        return (
          <g
            key={m.key}
            tabIndex={0}
            role="img"
            aria-label={describe}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="outline-none">
            <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill={active === i ? HOVER : "transparent"} rx="4" />
            <path d={columnPath(x0, y(m.invoiced), barW, y(0) - y(m.invoiced))} fill={SERIES.blue} />
            <path d={columnPath(x0 + barW + 2, y(m.collected), barW, y(0) - y(m.collected))} fill={SERIES.teal} />
            {!everyOther || (months.length - 1 - i) % 2 === 0 ? (
              <text x={center(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={active === i ? INK : INK_2} fontFamily={FONT}>
                {m.short}
              </text>
            ) : null}
          </g>
        );
      })}

      <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--color-border-emphasized)" strokeWidth="1" />
      <path d={line} fill="none" stroke={SERIES.orange} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
      {months.map((m, i) =>
        active === i || (active === null && i === months.length - 1) ? (
          <circle key={m.key} cx={center(i)} cy={y(m.expenses)} r="4" fill={SERIES.orange} stroke={SURFACE} strokeWidth="2" pointerEvents="none" />
        ) : null,
      )}

      {tip ? (
        <g pointerEvents="none" aria-hidden="true">
          <rect x={tipX} y={tipY} width={tipW} height={tipH} rx="8" fill={POPOVER} stroke="var(--color-border-emphasized)" />
          <text x={tipX + 12} y={tipY + 20} fontSize="12" fontWeight="600" fill={INK} fontFamily={FONT}>
            {tip.long}
          </text>
          {(
            [
              ["blue", t("board.cash.invoiced"), tip.invoicedText, "square"],
              ["teal", t("board.cash.collected"), tip.collectedText, "square"],
              ["orange", t("board.cash.expenses"), tip.expensesText, "line"],
            ] as const
          ).map(([color, name, value, shape], row) => (
            <g key={name} transform={`translate(${tipX + 12},${tipY + 38 + row * 17})`}>
              {shape === "line" ? (
                <line x1="0" x2="10" y1="-4" y2="-4" stroke={SERIES[color]} strokeWidth="2" strokeLinecap="round" />
              ) : (
                <rect x="0" y="-9" width="10" height="10" rx="2" fill={SERIES[color]} />
              )}
              <text x="16" y="0" fontSize="11" fill={INK_2} fontFamily={FONT}>
                {name}
              </text>
              <text x={tipW - 24} y="0" fontSize="11" fontWeight="600" textAnchor="end" fill={INK} fontFamily={FONT} className="tabular-nums">
                {value}
              </text>
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}

function CashflowTable({ months, label }: { months: CashflowMonth[]; label: string }) {
  const { t } = usePreferences();
  return (
    <DataTable
      label={label}
      density="compact"
      pageSize={months.length}
      columns={[
        { key: "month", header: t("board.cash.month"), minWidth: 120, grow: 1.4 },
        { key: "invoiced", header: t("board.cash.invoiced"), minWidth: 120, align: "end" },
        { key: "collected", header: t("board.cash.collected"), minWidth: 120, align: "end" },
        { key: "expenses", header: t("board.cash.expenses"), minWidth: 120, align: "end" },
      ]}
      rows={[...months].reverse().map((m) => ({
        id: m.key,
        cells: { month: m.long, invoiced: m.invoicedText, collected: m.collectedText, expenses: m.expensesText },
      }))}
    />
  );
}

// ───────────── Bars: one series, value at the tip ─────────────

export type BarRow = { key: string; label: string; value: number; valueText?: string; href?: string; color?: SeriesColor };

// A ranked list of quantities: the name above a thin bar, the value at the end.
// Each row can open the list behind it.
export function BarList({ rows, label, color = "blue" }: { rows: BarRow[]; label: string; color?: SeriesColor }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <VStack gap={3} role="list" aria-label={label}>
      {rows.map((row) => (
        <VStack key={row.key} gap={1} role="listitem">
          <HStack hAlign="between" vAlign="center" gap={2}>
            {row.href ? (
              <Link href={row.href}>
                <Text type="supporting" weight="medium">
                  {row.label}
                </Text>
              </Link>
            ) : (
              <Text type="supporting" weight="medium">
                {row.label}
              </Text>
            )}
            <Text type="supporting" weight="semibold" className="tabular-nums">
              {row.valueText ?? row.value}
            </Text>
          </HStack>
          <Bar value={row.value} max={max} color={row.color ?? color} label={`${row.label}: ${row.valueText ?? row.value}`} />
        </VStack>
      ))}
    </VStack>
  );
}

function Bar({ value, max, color, label }: { value: number; max: number; color: SeriesColor; label: string }) {
  const [ref, width] = useWidth(240);
  const w = value > 0 ? Math.max(6, (value / max) * width) : 0;
  return (
    <svg ref={ref} width="100%" height="8" role="img" aria-label={label}>
      <title>{label}</title>
      <rect x="0" y="0" width={width} height="8" rx="4" fill={HOVER} />
      {w > 0 ? <rect x="0" y="0" width={w} height="8" rx="4" fill={SERIES[color]} /> : null}
    </svg>
  );
}

// Left edges for blocks laid end to end with a 2px surface gap between them.
function layout(widths: number[]) {
  return widths.reduce<{ x: number; w: number }[]>((placed, w) => {
    const last = placed.at(-1);
    placed.push({ x: last ? last.x + last.w + 2 : 0, w });
    return placed;
  }, []);
}

// ───────────── Stacked bars: parts of each row ─────────────

export type StackedRow = {
  key: string;
  label: string;
  detail: string;
  href?: string;
  parts: { key: string; label: string; value: number; color: SeriesColor }[];
};

// Each row a whole split into parts (a person's open tasks: on time and late),
// all rows on the same scale so the longest bar is the heaviest load.
export function StackedBarList({ rows, label, legend }: { rows: StackedRow[]; label: string; legend: ReactNode }) {
  const max = Math.max(1, ...rows.map((row) => row.parts.reduce((total, part) => total + part.value, 0)));
  return (
    <VStack gap={3}>
      {legend}
      <VStack gap={3} role="list" aria-label={label}>
        {rows.map((row) => (
          <VStack key={row.key} gap={1} role="listitem">
            <HStack hAlign="between" vAlign="center" gap={2}>
              {row.href ? (
                <Link href={row.href}>
                  <Text type="supporting" weight="medium">
                    {row.label}
                  </Text>
                </Link>
              ) : (
                <Text type="supporting" weight="medium">
                  {row.label}
                </Text>
              )}
              <Text type="supporting" color="secondary" className="tabular-nums">
                {row.detail}
              </Text>
            </HStack>
            <StackedBar parts={row.parts} max={max} label={`${row.label}: ${row.detail}`} />
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}

function StackedBar({ parts, max, label }: { parts: StackedRow["parts"]; max: number; label: string }) {
  const [ref, width] = useWidth(240);
  const shown = parts.filter((part) => part.value > 0);
  const placed = layout(shown.map((part, i) => Math.max(4, (part.value / max) * width - (i < shown.length - 1 ? 2 : 0))));
  return (
    <svg ref={ref} width="100%" height="10" role="img" aria-label={label}>
      <rect x="0" y="0" width={width} height="10" rx="5" fill={HOVER} />
      {shown.map((part, i) => (
        <rect key={part.key} x={placed[i].x} y="0" width={placed[i].w} height="10" rx="5" fill={SERIES[part.color]}>
          <title>{`${part.label}: ${part.value}`}</title>
        </rect>
      ))}
    </svg>
  );
}

// ───────────── Segmented bar: one whole, its parts ─────────────

export type Segment = { key: string; label: string; value: number; color: SeriesColor; valueText?: string; href?: string };

// The tall segmented bar: each part its own block with its share inside when
// it fits; the legend below names the parts, in block order, with their values.
export function SegmentedBar({ segments, label }: { segments: Segment[]; label: string }) {
  const [ref, width] = useWidth(320);
  const [active, setActive] = useState<string | null>(null);
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  if (total === 0) return null;
  const shown = segments.filter((segment) => segment.value > 0);
  const gaps = (shown.length - 1) * 2;
  const placed = layout(shown.map((segment) => Math.max(3, (segment.value / total) * (width - gaps))));
  const pct = (value: number) => Math.round((value / total) * 100);
  return (
    <VStack gap={3}>
      <svg ref={ref} width="100%" height="28" role="img" aria-label={`${label}: ${shown.map((s) => `${s.label} ${s.valueText ?? s.value} (${pct(s.value)}%)`).join(", ")}`}>
        {shown.map((segment, i) => {
          const { x, w } = placed[i];
          return (
            <g key={segment.key} onMouseEnter={() => setActive(segment.key)} onMouseLeave={() => setActive(null)}>
              <rect x={x} y="0" width={w} height="28" rx="4" fill={SERIES[segment.color]} fillOpacity={active && active !== segment.key ? 0.45 : 1}>
                <title>{`${segment.label}: ${segment.valueText ?? segment.value} (${pct(segment.value)}%)`}</title>
              </rect>
              {w >= 40 ? (
                <text x={x + 8} y="14" dy="0.35em" fontSize="11" fontWeight="600" fill={LIGHT_FILLS.has(segment.color) ? "var(--color-on-light)" : "var(--color-on-dark)"} fontFamily={FONT} pointerEvents="none">
                  {pct(segment.value)}%
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <VStack gap={1.5}>
        {shown.map((segment) => (
          <HStack key={segment.key} hAlign="between" vAlign="center" gap={2}>
            <HStack gap={2} vAlign="center">
              <Swatch color={segment.color} />
              {segment.href ? (
                <Link href={segment.href}>
                  <Text type="supporting">{segment.label}</Text>
                </Link>
              ) : (
                <Text type="supporting">{segment.label}</Text>
              )}
            </HStack>
            <Text type="supporting" weight="semibold" className="tabular-nums">
              {segment.valueText ?? segment.value}
            </Text>
          </HStack>
        ))}
      </VStack>
    </VStack>
  );
}

// ───────────── Months: stacked columns, each month a door to its list ─────────────

export type MonthColumn = {
  key: string;
  short: string;
  long: string;
  // One value per series, in the order of `series`.
  values: number[];
  // The same values as written for the reader (money); the numbers otherwise.
  texts?: string[];
  // The list behind the month (its requests, its invoices...).
  href?: string;
};

// Up to three series in one column per month, on one axis: stacked when they
// are parts of one total (faults and planned visits), side by side when they
// are not (projects started and finished). Stacked parts have a 2px surface
// gap between them and the rounded end on the top part only.
// Hover or focus shows the month's values and total; a click or Enter opens
// the month's list. A chart/table switch keeps every value reachable.
export function MonthColumns({
  label,
  series,
  months,
  totalLabel,
  grouped = false,
  height = 240,
  variant = "columns",
}: {
  label: string;
  series: { label: string; color: SeriesColor }[];
  months: MonthColumn[];
  totalLabel?: string;
  grouped?: boolean;
  // The plot's height in pixels (a smaller chart on the overview).
  height?: number;
  // "line": one series as a smooth line over a fading area (a trend).
  variant?: "columns" | "line";
}) {
  const { t } = usePreferences();
  const [view, setView] = useState<"chart" | "table">("chart");
  const text = (m: MonthColumn, i: number) => m.texts?.[i] ?? String(m.values[i]);
  return (
    <VStack gap={3}>
      <HStack hAlign={series.length > 1 ? "between" : "end"} vAlign="center" gap={3} wrap="wrap">
        {series.length > 1 ? <Legend items={series} /> : null}
        <SegmentedControl label={t("board.view.label")} value={view} onChange={(value) => setView(value as "chart" | "table")} size="sm">
          <SegmentedControlItem value="chart" label={t("board.view.chart")} />
          <SegmentedControlItem value="table" label={t("board.view.table")} />
        </SegmentedControl>
      </HStack>
      {view === "chart" ? (
        variant === "line" ? (
          <MonthLinePlot label={label} series={series[0]} months={months} height={height} />
        ) : (
          <MonthColumnsPlot label={label} series={series} months={months} totalLabel={totalLabel} grouped={grouped} height={height} />
        )
      ) : (
        <DataTable
          label={label}
          density="compact"
          pageSize={months.length}
          columns={[
            { key: "month", header: t("board.cash.month"), minWidth: 130, grow: 1.4 },
            ...series.map((entry, i) => ({ key: `s${i}`, header: entry.label, minWidth: 110, align: "end" as const })),
          ]}
          rows={months.map((m) => ({
            id: m.key,
            cells: {
              month: m.href ? <Link href={m.href}>{m.long}</Link> : m.long,
              ...Object.fromEntries(series.map((_, i) => [`s${i}`, text(m, i)])),
            },
          }))}
        />
      )}
    </VStack>
  );
}

function MonthColumnsPlot({
  label,
  series,
  months,
  totalLabel,
  grouped,
  height,
}: {
  label: string;
  series: { label: string; color: SeriesColor }[];
  months: MonthColumn[];
  totalLabel?: string;
  grouped: boolean;
  height: number;
}) {
  const router = useRouter();
  const compact = useCompact();
  const [ref, width] = useWidth(640);
  const [active, setActive] = useState<number | null>(null);
  const pad = { top: 12, right: 8, bottom: 28, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const sums = months.map((m) => m.values.reduce((total, value) => total + value, 0));
  const { top, ticks } = niceScale(grouped ? Math.max(...months.flatMap((m) => m.values)) : Math.max(...sums));
  const y = (value: number) => pad.top + plotH * (1 - value / top);
  const band = plotW / months.length;
  const barW = grouped ? Math.max(3, Math.min(20, (band - 12 - (series.length - 1) * 2) / series.length)) : Math.max(6, Math.min(24, band - 14));
  const center = (i: number) => pad.left + band * i + band / 2;
  const everyOther = band < 34;
  const text = (m: MonthColumn, i: number) => m.texts?.[i] ?? String(m.values[i]);

  const tip = active === null ? null : months[active];
  const tipW = 200;
  const tipH = 30 + series.length * 17 + (series.length > 1 && !grouped ? 19 : 0);
  const tipX = active === null ? 0 : Math.min(Math.max(center(active) - tipW / 2, pad.left), width - pad.right - tipW);

  return (
    <svg ref={ref} width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label} onMouseLeave={() => setActive(null)}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth="1" />
          <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill={INK_2} fontFamily={FONT} className="tabular-nums">
            {compact(tick)}
          </text>
        </g>
      ))}

      {months.map((m, i) => {
        // The parts from the baseline up, a 2px gap between touching parts.
        let base = 0;
        const parts = m.values.map((value, s) => {
          const start = base;
          base += value;
          return { s, value, y0: y(start), y1: y(base) };
        });
        const shown = parts.filter((part) => part.value > 0);
        const topPart = shown.at(-1)?.s;
        const describe = `${m.long}: ${series.map((entry, s) => `${entry.label} ${text(m, s)}`).join(", ")}`;
        const open = () => (m.href ? router.push(m.href) : undefined);
        return (
          <g
            key={m.key}
            tabIndex={0}
            role={m.href ? "link" : "img"}
            aria-label={describe}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === "Enter") open();
            }}
            className={m.href ? "cursor-pointer outline-none" : "outline-none"}>
            <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill={active === i ? HOVER : "transparent"} rx="4" />
            {grouped
              ? m.values.map((value, s) => {
                  const x = center(i) - (series.length * barW + (series.length - 1) * 2) / 2 + s * (barW + 2);
                  return value > 0 ? <path key={s} d={columnPath(x, y(value), barW, y(0) - y(value))} fill={SERIES[series[s].color]} /> : null;
                })
              : shown.map((part) => {
              const x = center(i) - barW / 2;
              const gap = part.s === topPart ? 0 : 2;
              const h = part.y0 - part.y1 - gap;
              if (h <= 0) return null;
              return part.s === topPart ? (
                <path key={part.s} d={columnPath(x, part.y1, barW, h)} fill={SERIES[series[part.s].color]} />
              ) : (
                <rect key={part.s} x={x} y={part.y1 + gap} width={barW} height={h} fill={SERIES[series[part.s].color]} />
              );
            })}
            {!everyOther || (months.length - 1 - i) % 2 === 0 ? (
              <text x={center(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={active === i ? INK : INK_2} fontFamily={FONT}>
                {m.short}
              </text>
            ) : null}
          </g>
        );
      })}

      <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--color-border-emphasized)" strokeWidth="1" />

      {tip && active !== null ? (
        <g pointerEvents="none" aria-hidden="true">
          <rect x={tipX} y={pad.top + 2} width={tipW} height={tipH} rx="8" fill={POPOVER} stroke="var(--color-border-emphasized)" />
          <text x={tipX + 12} y={pad.top + 22} fontSize="12" fontWeight="600" fill={INK} fontFamily={FONT}>
            {tip.long}
          </text>
          {series.map((entry, s) => (
            <g key={entry.label} transform={`translate(${tipX + 12},${pad.top + 40 + s * 17})`}>
              <rect x="0" y="-9" width="10" height="10" rx="2" fill={SERIES[entry.color]} />
              <text x="16" y="0" fontSize="11" fill={INK_2} fontFamily={FONT}>
                {entry.label}
              </text>
              <text x={tipW - 24} y="0" fontSize="11" fontWeight="600" textAnchor="end" fill={INK} fontFamily={FONT} className="tabular-nums">
                {text(tip, s)}
              </text>
            </g>
          ))}
          {series.length > 1 && !grouped ? (
            <g transform={`translate(${tipX + 12},${pad.top + 40 + series.length * 17 + 2})`}>
              <text x="16" y="0" fontSize="11" fontWeight="600" fill={INK_2} fontFamily={FONT}>
                {totalLabel ?? "Total"}
              </text>
              <text x={tipW - 24} y="0" fontSize="11" fontWeight="600" textAnchor="end" fill={INK} fontFamily={FONT} className="tabular-nums">
                {sums[active]}
              </text>
            </g>
          ) : null}
        </g>
      ) : null}
    </svg>
  );
}

// One series month by month as a smooth line over an area that fades to the
// baseline: a point per month, the hovered or focused one ringed, with its
// value in a tooltip; a month with a list behind it opens it on click/Enter.
function MonthLinePlot({ label, series, months, height }: { label: string; series: { label: string; color: SeriesColor }; months: MonthColumn[]; height: number }) {
  const router = useRouter();
  const compact = useCompact();
  const [ref, width] = useWidth(640);
  const [active, setActive] = useState<number | null>(null);
  const fade = `line-${useId().replace(/:/g, "")}`;
  const pad = { top: 12, right: 12, bottom: 28, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const { top, ticks } = niceScale(Math.max(...months.map((m) => m.values[0] ?? 0)));
  const y = (value: number) => pad.top + plotH * (1 - value / top);
  const band = plotW / months.length;
  const center = (i: number) => pad.left + band * i + band / 2;
  const everyOther = band < 34;
  const color = SERIES[series.color];
  const points = months.map((m, i) => [center(i), y(m.values[0] ?? 0)] as const);
  // Catmull-Rom to cubic Bézier, tension 1/6: smooth, no wild overshoot.
  let line = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[Math.max(0, i - 1)];
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const [x3, y3] = points[Math.min(points.length - 1, i + 2)];
    line += `C${(x1 + (x2 - x0) / 6).toFixed(1)},${(y1 + (y2 - y0) / 6).toFixed(1)} ${(x2 - (x3 - x1) / 6).toFixed(1)},${(y2 - (y3 - y1) / 6).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  }
  const area = `${line}L${points.at(-1)![0].toFixed(1)},${y(0)}L${points[0][0].toFixed(1)},${y(0)}Z`;
  const text = (m: MonthColumn) => m.texts?.[0] ?? String(m.values[0]);
  const tip = active === null ? null : months[active];
  const tipW = 200;
  const tipH = 48;
  const tipX = active === null ? 0 : Math.min(Math.max(center(active) - tipW / 2, pad.left), width - pad.right - tipW);
  return (
    <svg ref={ref} width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label} onMouseLeave={() => setActive(null)}>
      <defs>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth="1" />
          <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize="11" fill={INK_2} fontFamily={FONT} className="tabular-nums">
            {compact(tick)}
          </text>
        </g>
      ))}
      <path d={area} fill={`url(#${fade})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {months.map((m, i) => {
        const open = () => (m.href ? router.push(m.href) : undefined);
        return (
          <g
            key={m.key}
            tabIndex={0}
            role={m.href ? "link" : "img"}
            aria-label={`${m.long}: ${series.label} ${text(m)}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === "Enter") open();
            }}
            className={m.href ? "cursor-pointer outline-none" : "outline-none"}>
            <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill="transparent" />
            <circle cx={points[i][0]} cy={points[i][1]} r={active === i ? 5 : 3.5} fill={active === i ? color : SURFACE} stroke={color} strokeWidth="2" />
            {!everyOther || (months.length - 1 - i) % 2 === 0 ? (
              <text x={center(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={active === i ? INK : INK_2} fontFamily={FONT}>
                {m.short}
              </text>
            ) : null}
          </g>
        );
      })}
      {tip && active !== null ? (
        <g pointerEvents="none" aria-hidden="true">
          <rect x={tipX} y={pad.top + 2} width={tipW} height={tipH} rx="8" fill={POPOVER} stroke="var(--color-border-emphasized)" />
          <text x={tipX + 12} y={pad.top + 21} fontSize="12" fontWeight="600" fill={INK} fontFamily={FONT}>
            {tip.long}
          </text>
          <text x={tipX + 12} y={pad.top + 39} fontSize="11" fill={INK_2} fontFamily={FONT}>
            {series.label}
          </text>
          <text x={tipX + tipW - 12} y={pad.top + 39} fontSize="11" fontWeight="600" textAnchor="end" fill={INK} fontFamily={FONT} className="tabular-nums">
            {text(tip)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
