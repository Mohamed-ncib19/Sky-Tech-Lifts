"use client";

// The month of maintenance and repair visits: a grid of weeks on wide screens,
// a list of days on narrow ones. Each visit opens its request. The kind of work
// is told by its colour and by the words beside it, never by colour alone.

import NextLink from "next/link";
import { usePreferences } from "@/i18n/client";
import { HStack, Text, VStack } from "./ds";
import { StatusBadge } from "./status-badge";

export type CalendarVisit = {
  id: string;
  reference: string;
  requestId: string;
  day: string;
  time: string | null;
  status: string;
  kind: "maintenance" | "repair";
  building: string;
  customer: string;
  elevator: string | null;
  technicians: string[];
};

const KIND_STYLE = {
  maintenance: "bg-blue-subtle border-l-blue-vivid",
  repair: "bg-orange-subtle border-l-orange-vivid",
} as const;
const DONE = ["completed"];
const SHOWN_PER_DAY = 3;

// The days shown for a month: whole weeks from Monday, so the grid stays square.
function weeksOf(month: string) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const last = new Date(Date.UTC(year, m, 0));
  const days: { key: string; date: Date; inMonth: boolean }[] = [];
  for (let d = new Date(start); d <= last || days.length % 7 !== 0; d.setUTCDate(d.getUTCDate() + 1)) {
    days.push({ key: d.toISOString().slice(0, 10), date: new Date(d), inMonth: d.getUTCMonth() === m - 1 });
  }
  return days;
}

function VisitChip({ visit, kindLabel }: { visit: CalendarVisit; kindLabel: string }) {
  const done = DONE.includes(visit.status);
  return (
    <NextLink
      href={`/admin/maintenance/${visit.requestId}`}
      title={`${visit.reference}, ${kindLabel}: ${visit.building} (${visit.customer})${visit.technicians.length ? `, ${visit.technicians.join(", ")}` : ""}`}
      className={`block truncate rounded-sm border-l-[3px] px-1.5 py-0.5 text-xs text-primary no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 ${KIND_STYLE[visit.kind]} ${done ? "opacity-60 line-through" : ""}`}>
      {visit.time ? <span className="tabular-nums font-medium">{visit.time} </span> : null}
      {visit.building}
    </NextLink>
  );
}

export function VisitCalendar({ month, today, visits }: { month: string; today: string; visits: CalendarVisit[] }) {
  const { locale, t } = usePreferences();
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const days = weeksOf(month);
  const byDay = new Map<string, CalendarVisit[]>();
  for (const visit of visits) byDay.set(visit.day, [...(byDay.get(visit.day) ?? []), visit]);
  const weekday = new Intl.DateTimeFormat(tag, { weekday: "short", timeZone: "UTC" });
  const longDay = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const kindLabel = (kind: CalendarVisit["kind"]) => t(kind === "maintenance" ? "cal.kind.maintenance" : "cal.kind.repair");
  const busyDays = [...byDay.keys()].sort();

  return (
    <VStack gap={4}>
      <HStack gap={4} wrap="wrap">
        {(["maintenance", "repair"] as const).map((kind) => (
          <HStack key={kind} gap={2} align="center">
            <span aria-hidden="true" className={`inline-block h-3 w-3 rounded-sm border-l-[3px] ${KIND_STYLE[kind]}`} />
            <Text color="secondary">{kindLabel(kind)}</Text>
          </HStack>
        ))}
      </HStack>

      {/* Wide screens: the month as a grid of weeks. */}
      <div className="hidden overflow-hidden rounded-lg border border-border bg-card md:block">
        <div className="grid grid-cols-7 border-b border-border bg-muted/40">
          {days.slice(0, 7).map((day) => (
            <div key={day.key} className="px-2 py-1.5 text-xs font-medium text-secondary">
              {weekday.format(day.date)}
            </div>
          ))}
        </div>
        <ol className="grid grid-cols-7" aria-label={t("cal.monthGrid")}>
          {days.map((day, index) => {
            const list = byDay.get(day.key) ?? [];
            const isToday = day.key === today;
            return (
              <li
                key={day.key}
                aria-label={`${longDay.format(day.date)}: ${t("cal.visitCount", { count: list.length })}`}
                className={`min-h-28 border-border p-1.5 ${index % 7 === 6 ? "" : "border-r"} ${index < days.length - 7 ? "border-b" : ""} ${day.inMonth ? "" : "bg-muted/30"}`}>
                <div className="mb-1 flex justify-end">
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                      isToday ? "bg-accent font-semibold text-on-accent" : day.inMonth ? "text-primary" : "text-secondary"
                    }`}>
                    {day.date.getUTCDate()}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  {list.slice(0, SHOWN_PER_DAY).map((visit) => (
                    <VisitChip key={visit.id} visit={visit} kindLabel={kindLabel(visit.kind)} />
                  ))}
                  {list.length > SHOWN_PER_DAY ? (
                    <a href={`#day-${day.key}`} className="px-1.5 text-xs text-secondary hover:underline">
                      {t("cal.more", { count: list.length - SHOWN_PER_DAY })}
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Every visit by day: the whole list on narrow screens, and below the
          grid the days it could not show in full. */}
      <VStack gap={3}>
        {busyDays.length === 0 ? <Text color="secondary">{t("cal.none")}</Text> : null}
        {busyDays.map((key) => {
          const list = byDay.get(key)!;
          const onlyNarrow = list.length <= SHOWN_PER_DAY;
          return (
            <section key={key} id={`day-${key}`} className={`scroll-mt-24 ${onlyNarrow ? "md:hidden" : ""}`}>
              <Text type="label">
                {longDay.format(new Date(`${key}T00:00:00Z`))}
                {key === today ? ` (${t("cal.today")})` : ""}
              </Text>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {list.map((visit) => (
                  <li key={visit.id} className={`rounded-md border-l-[3px] px-3 py-2 ${KIND_STYLE[visit.kind]}`}>
                    <HStack gap={3} align="center" wrap="wrap" justify="between">
                      <VStack gap={0}>
                        <NextLink href={`/admin/maintenance/${visit.requestId}`} className="font-medium text-primary hover:underline">
                          {visit.time ? `${visit.time}  ` : ""}
                          {visit.building}
                        </NextLink>
                        <Text type="supporting" color="secondary">
                          {[kindLabel(visit.kind), visit.reference, visit.elevator, visit.customer, visit.technicians.join(", ") || null]
                            .filter(Boolean)
                            .join(", ")}
                        </Text>
                      </VStack>
                      <StatusBadge status={visit.status} />
                    </HStack>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </VStack>
    </VStack>
  );
}
