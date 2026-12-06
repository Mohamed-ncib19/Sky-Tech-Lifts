// Small helpers shared by the files of the maintenance module.

import type { Prisma } from "@/generated/prisma/client";
import { can, type AccessContext } from "@/server/policy/can";

// The administration: people who decide on requests or may see all maintenance.
export const seesAllMaintenance = (ctx: AccessContext) =>
  ctx.userType === "internal" && (can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all"));

// The visits a person carries out: theirs only. The filter is part of the query.
export const mine = (ctx: AccessContext): Prisma.MaintenanceInterventionWhereInput => ({
  status: { not: "cancelled" },
  assignments: { some: { assigneeId: ctx.userId, endedAt: null } },
});

export const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
export const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

// The name of a person, employee or client user.
export const person = { select: { employeeProfile: { select: { fullName: true } }, clientUser: { select: { fullName: true } } } } as const;
export type Person = { employeeProfile: { fullName: string } | null; clientUser: { fullName: string } | null } | null;
export const nameOf = (user: Person) => user?.employeeProfile?.fullName ?? user?.clientUser?.fullName ?? null;

// A time of day is stored as a time without date; "HH:MM" everywhere else.
export const timeOf = (value: Date | null) => (value ? value.toISOString().slice(11, 16) : null);
export const timeValue = (time: string | null) => (time ? new Date(`1970-01-01T${time}:00Z`) : null);

// "14 Dec 2026 at 10:00" or "14 Dec 2026".
export const whenText = (date: Date, time: string | null) => `${dayFormat.format(date)}${time ? ` at ${time}` : ""}`;
