// Display helpers. Amounts arrive as exact decimal text and are never converted
// to floating point; dates stored as calendar days are shown in UTC so the day
// does not shift with the viewer's time zone.

import type { Locale } from "@/i18n/types";

const NBSP = " ";
const dayFormatEn = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const dayFormatFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(date: Date | null | undefined, locale: Locale = "en"): string {
  if (!date) return locale === "fr" ? "Non défini" : "Not set";
  return (locale === "fr" ? dayFormatFr : dayFormatEn).format(date);
}

const dateTimeFormatEn = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const dateTimeFormatFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

// A moment (not a calendar day): "6 Dec 2026, 14:05" / "6 déc. 2026, 14:05".
export function formatDateTime(date: Date, locale: Locale = "en"): string {
  return (locale === "fr" ? dateTimeFormatFr : dateTimeFormatEn).format(date);
}

const longDayEn = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const longDayFr = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export function formatTodayHeading(date: Date = new Date(), locale: Locale = "en"): string {
  const formatted = (locale === "fr" ? longDayFr : longDayEn).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatMoney(amount: string, currency: string): string {
  const [whole, fraction = ""] = amount.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${grouped}.${fraction.padEnd(3, "0")}${NBSP}${currency}`;
}

// A quantity as people write it: "12.500" reads "12.5", "3.000" reads "3".
export function formatQuantity(value: string): string {
  if (!value.includes(".")) return value;
  const [whole, decimals] = value.split(".");
  const kept = decimals.replace(/0+$/, "");
  return kept ? `${whole}.${kept}` : whole;
}
