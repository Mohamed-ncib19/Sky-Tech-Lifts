import type { Locale } from "@/i18n/types";
import { Button, HStack } from "@/ui/ds";

// What the statistics tabs of the dashboard share: the year shown, the months
// of that year with the dates of the list behind each, and the layouts.

export type DashboardView = "overview" | "projects" | "maintenance" | "finance" | "fleet";

// Wide screens: the main column twice the width of the side column.
export const MAIN_AND_SIDE = "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
export const KPI_COLUMNS = { minWidth: 220, max: 4, repeat: "fit" } as const;
export const THREE_COLUMNS = { minWidth: 300, max: 3, repeat: "fit" } as const;

const iso = (date: Date) => date.toISOString().slice(0, 10);

// The first and last day of a month (1..12), for the lists' date filters.
export function monthRange(year: number, month: number) {
  return { from: iso(new Date(Date.UTC(year, month - 1, 1))), to: iso(new Date(Date.UTC(year, month, 0))) };
}

export const yearRange = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

// "janv." and "janvier 2026" for each month of the year.
export function monthNames(year: number, locale: Locale) {
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const short = new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, i) => {
    const day = new Date(Date.UTC(year, i, 1));
    return { month: i + 1, key: `${year}-${String(i + 1).padStart(2, "0")}`, short: short.format(day).replace(".", ""), long: long.format(day) };
  });
}

// The years a statistics tab can show: this one and the four before.
export function yearsAround(today = new Date()) {
  const current = today.getUTCFullYear();
  return Array.from({ length: 5 }, (_, i) => current - i);
}

// One button per year, the shown one filled; each a link, so a year can be
// bookmarked and shared.
export function YearPicker({ view, year, label }: { view: DashboardView; year: number; label: string }) {
  return (
    <HStack gap={1.5} wrap="wrap" vAlign="center" role="group" aria-label={label}>
      {yearsAround().map((y) => (
        <Button key={y} label={String(y)} href={`/admin?view=${view}&year=${y}`} variant={y === year ? "primary" : "secondary"} size="sm" />
      ))}
    </HStack>
  );
}
