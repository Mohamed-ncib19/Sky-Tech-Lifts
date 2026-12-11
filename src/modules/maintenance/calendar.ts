import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { parseInput } from "@/server/validation";
import { LEAD_KINDS, leadKindOf, type LeadKind } from "./leads";
import { nameOf, person, seesAllMaintenance, timeOf } from "./shared";

// The calendar of visits: every maintenance and repair visit planned in a
// month, on the day it is booked. The administration sees them all; a chief
// sees the visits of the work they lead, a technician the visits given to them.

const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "A month is written as 2026-12."),
  kind: z.enum(LEAD_KINDS as [LeadKind, ...LeadKind[]]).optional(),
});
export type VisitCalendarQuery = z.input<typeof monthSchema>;

const MAX_VISITS = 1000;

function calendarScope(ctx: AccessContext): Prisma.MaintenanceInterventionWhereInput {
  if (seesAllMaintenance(ctx)) return {};
  if (ctx.userType !== "internal" || !(can(ctx, "maintenance.lead") || can(ctx, "maintenance.execute"))) {
    throw new ForbiddenError("You may not see the maintenance calendar.");
  }
  return {
    OR: [
      { request: { leadId: ctx.userId } },
      { assignments: { some: { assigneeId: ctx.userId, endedAt: null } } },
    ],
  };
}

export async function listVisitCalendar(ctx: AccessContext, query: VisitCalendarQuery) {
  const scope = calendarScope(ctx);
  const { month, kind } = parseInput(monthSchema, query);
  const first = new Date(`${month}-01T00:00:00Z`);
  const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
  const rows = await prisma.maintenanceIntervention.findMany({
    where: { AND: [scope, { scheduledDate: { gte: first, lt: next }, status: { not: "cancelled" } }] },
    orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }, { reference: "asc" }],
    take: MAX_VISITS,
    select: {
      id: true,
      reference: true,
      scheduledDate: true,
      scheduledTime: true,
      status: true,
      priority: true,
      request: {
        select: {
          id: true,
          reference: true,
          category: true,
          building: { select: { name: true } },
          customer: { select: { name: true } },
          elevator: { select: { reference: true } },
          lead: person,
        },
      },
      assignments: { where: { endedAt: null }, select: { assignee: person } },
    },
  });
  return rows
    .map((row) => ({
      id: row.id,
      reference: row.reference,
      requestId: row.request.id,
      requestReference: row.request.reference,
      day: row.scheduledDate.toISOString().slice(0, 10),
      time: timeOf(row.scheduledTime),
      status: row.status,
      priority: row.priority,
      category: row.request.category,
      kind: leadKindOf(row.request.category),
      building: row.request.building.name,
      customer: row.request.customer.name,
      elevator: row.request.elevator?.reference ?? null,
      lead: nameOf(row.request.lead),
      technicians: row.assignments.map((a) => nameOf(a.assignee)).filter((name): name is string => Boolean(name)),
    }))
    .filter((visit) => !kind || visit.kind === kind);
}
