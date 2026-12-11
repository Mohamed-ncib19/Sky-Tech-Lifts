import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listVisitCalendar } from "@/modules/maintenance";
import { Button, HStack } from "@/ui/ds";
import { Page } from "@/ui/shell";
import { VisitCalendar } from "@/ui/visit-calendar";
import { orNotFound } from "../form-helpers";

export const generateMetadata = pageTitle("pages.calendar.title");

const KINDS = ["maintenance", "repair"] as const;
type Kind = (typeof KINDS)[number];

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (year: number, monthIndex: number) => {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
};

// Every maintenance and repair visit of a month, on the day it is booked. The
// month and the kind of work are in the address; a value that makes no sense
// falls back to this month and both kinds.
export default async function CalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const asked = one(params.month);
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7);
  const askedKind = one(params.kind);
  const kind = KINDS.includes(askedKind as Kind) ? (askedKind as Kind) : undefined;
  const visits = await orNotFound(listVisitCalendar(session.ctx, { month, kind }));

  const [year, m] = month.split("-").map(Number);
  const link = (target: string, k: Kind | undefined = kind) => `/admin/calendar?month=${target}${k ? `&kind=${k}` : ""}`;
  const title = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );

  return (
    <Page
      title={t("pages.calendar.title")}
      subtitle={t("pages.calendar.subtitle")}
      actions={
        <HStack gap={2} wrap="wrap">
          <Button label={t("cal.previous")} href={link(keyOf(year, m - 2))} variant="secondary" />
          <Button label={t("cal.thisMonth")} href={link(today.slice(0, 7))} variant="secondary" />
          <Button label={t("cal.next")} href={link(keyOf(year, m))} variant="secondary" />
        </HStack>
      }>
      <HStack gap={3} align="center" justify="between" wrap="wrap">
        <h2 className="text-xl font-semibold capitalize">{title}</h2>
        <nav aria-label={t("cal.kindFilter")}>
          <HStack gap={2} wrap="wrap">
            <Button label={t("cal.kind.all")} href={link(month, undefined)} variant={kind ? "ghost" : "secondary"} size="sm" />
            {KINDS.map((k) => (
              <Button key={k} label={t(`cal.kind.${k}`)} href={link(month, k)} variant={kind === k ? "secondary" : "ghost"} size="sm" />
            ))}
          </HStack>
        </nav>
      </HStack>
      <VisitCalendar month={month} today={today} visits={visits} />
    </Page>
  );
}
