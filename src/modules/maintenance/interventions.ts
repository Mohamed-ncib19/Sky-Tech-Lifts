import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import {
  INTERVENTION_PRIORITY_KEYS,
  OPEN_INTERVENTION_STATUSES,
  checkAppointment,
  checkAssignment,
  checkReschedule,
  type InterventionPriority,
} from "@/domain/maintenance-intervention";
import { parsePreferredTime, type RequestCategory, type RequestUrgency } from "@/domain/maintenance-request";
import { listActiveUserIdsWithPermission, listAssignableUsers } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { earlierVisitsOn } from "./history";
import { leads } from "./leads";
import { myReportOf } from "./reports";
import { clientRecipientsOf } from "./recipients";
import { mine, nameOf, person, startOfToday, timeOf, timeValue, whenText } from "./shared";

// Maintenance visits ("interventions"): the appointment and who carries it out
// (MRQ-07..09, MRQ-11..13). The visit is created when the appointment is
// confirmed. Its date is the company's decision and lives here; the client's
// preferred date stays on the request, untouched. Every confirmed or moved
// appointment is also written to the schedule history, which is append-only.

const validTime = (value: string | undefined) => {
  try {
    parsePreferredTime(value);
    return true;
  } catch {
    return false;
  }
};

const id = (message: string) => z.string().refine(isUuid, message);
const optionalText = z.string().trim().max(5000).optional();
const timeField = z.string().optional().refine(validTime, "The time must look like 09:30.");

// The administration holds the permission; a chief may do the same on the
// work given to them (leads.ts).
function assertOn(ctx: AccessContext, permission: "maintenance.schedule" | "maintenance.assign", leadId: string | null, message: string) {
  if (ctx.userType !== "internal" || !(can(ctx, permission) || leads(ctx, leadId))) throw new ForbiddenError(message);
}

const internalOnly = (ctx: AccessContext, message: string) => {
  if (ctx.userType !== "internal") throw new ForbiddenError(message);
};

const refused = (check: { code: string; message: string }) => new ValidationError(check.code, check.message);

// ── Confirming the appointment ──

const confirmSchema = z.object({
  requestId: id("Unknown request."),
  date: z.date({ error: "Choose the appointment date." }),
  time: timeField,
  instructions: optionalText,
  priority: z.enum(INTERVENTION_PRIORITY_KEYS, { error: "Choose a priority." }).default("normal"),
  // Given together with the date, the visit is assigned in the same step.
  assigneeId: id("Choose a person.").optional(),
  internalNotes: optionalText,
});

export async function confirmAppointment(ctx: AccessContext, rawInput: z.input<typeof confirmSchema>) {
  internalOnly(ctx, "You may not set maintenance appointments.");
  const input = parseInput(confirmSchema, rawInput);
  const time = parsePreferredTime(input.time);

  return prisma.$transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        reference: true,
        status: true,
        submittedById: true,
        leadId: true,
        interventions: { where: { status: { in: [...OPEN_INTERVENTION_STATUSES] } }, select: { id: true } },
      },
    });
    if (!request) throw new NotFoundError();
    assertOn(ctx, "maintenance.schedule", request.leadId, "You may not set maintenance appointments.");
    if (input.assigneeId) assertOn(ctx, "maintenance.assign", request.leadId, "You may not assign maintenance visits.");
    const check = checkAppointment({
      requestStatus: request.status,
      hasOpenVisit: request.interventions.length > 0,
      date: input.date,
      today: startOfToday(),
    });
    if (!check.ok) throw refused(check);

    return scheduleIn(tx, ctx, request, { ...input, time });
  });
}

// Creates the visit of a request with its appointment: the schedule history,
// the event the client reads, and the assignment when a person is named.
// Shared by confirming a client's request and by planning an inspection
// (contracts.ts), which announces the visit to the client in its own words.
export async function scheduleIn(
  tx: Tx,
  ctx: AccessContext,
  request: { id: string; reference: string },
  input: {
    date: Date;
    time: string | null;
    instructions?: string;
    priority: InterventionPriority;
    assigneeId?: string;
    internalNotes?: string;
    announce?: boolean;
  },
) {
  const time = input.time;
  const reference = await nextReference(tx, "INT", { width: 4 });
  const visit = await tx.maintenanceIntervention.create({
    data: {
      reference,
      requestId: request.id,
      scheduledDate: input.date,
      scheduledTime: timeValue(time),
      instructions: input.instructions || null,
      priority: input.priority,
      createdById: ctx.userId,
    },
    select: { id: true, reference: true, status: true },
  });
  // Given together with the date, the visit is assigned in the same step.
  const finish = async () => {
    if (!input.assigneeId) return visit;
    await assignIn(tx, ctx, visit.id, input.assigneeId, input.internalNotes);
    return { ...visit, status: "assigned" };
  };
  await tx.maintenanceScheduleChange.create({
    data: {
      requestId: request.id,
      interventionId: visit.id,
      changeType: "confirmed",
      newDate: input.date,
      newTime: timeValue(time),
      actorId: ctx.userId,
    },
  });
  await tx.maintenanceEvent.create({
    data: {
      requestId: request.id,
      interventionId: visit.id,
      eventType: "appointment_confirmed",
      actorId: ctx.userId,
      clientVisible: true,
      payload: { date: input.date.toISOString().slice(0, 10), time },
    },
  });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "maintenance_intervention.scheduled",
    entityType: "maintenance_intervention",
    entityId: visit.id,
    changes: { reference, requestId: request.id, date: input.date.toISOString().slice(0, 10), time },
  });
  // NTF-04: the client is told the appointment.
  if (input.announce === false) return finish();
  await notify(tx, {
    recipientIds: await clientRecipientsOf(tx, request.id),
    type: "maintenance_request.appointment_confirmed",
    title: `Appointment confirmed: ${request.reference}`,
    body: `${whenText(input.date, time)}.`,
    linkPath: `/portal/requests/${request.id}`,
  });

  return finish();
}

// ── Assigning ──

const assignSchema = z.object({
  interventionId: id("Unknown visit."),
  assigneeId: id("Choose a person."),
  internalNotes: optionalText,
});

// Gives the visit to a person, or to another person (MRQ-09, MRQ-13).
export async function assignIntervention(ctx: AccessContext, rawInput: z.input<typeof assignSchema>) {
  internalOnly(ctx, "You may not assign maintenance visits.");
  const input = parseInput(assignSchema, rawInput);
  await prisma.$transaction((tx) => assignIn(tx, ctx, input.interventionId, input.assigneeId, input.internalNotes));
}

async function assignIn(tx: Tx, ctx: AccessContext, interventionId: string, assigneeId: string, internalNotes?: string) {
  const visit = await tx.maintenanceIntervention.findUnique({
    where: { id: interventionId },
    select: {
      id: true,
      reference: true,
      status: true,
      scheduledDate: true,
      scheduledTime: true,
      request: { select: { id: true, leadId: true, customer: { select: { name: true } }, building: { select: { name: true } } } },
      assignments: { where: { endedAt: null }, select: { id: true, assigneeId: true } },
    },
  });
  if (!visit) throw new NotFoundError();
  assertOn(ctx, "maintenance.assign", visit.request.leadId, "You may not assign maintenance visits.");
  const check = checkAssignment(visit.status);
  if (!check.ok) throw refused(check);
  if (!(await listActiveUserIdsWithPermission(tx, "maintenance.execute")).includes(assigneeId)) {
    throw new ValidationError("assignee_not_allowed", "Choose a person who carries out maintenance.");
  }
  const current = visit.assignments[0];
  if (current?.assigneeId === assigneeId) {
    throw new ValidationError("already_assigned", "This person already has the visit.");
  }
  const linkPath = `/field/interventions/${visit.id}`;

  if (current) {
    // The earlier assignment is ended, not rewritten: it stays on record.
    await tx.maintenanceAssignment.update({
      where: { id: current.id },
      data: { endedAt: new Date(), endedById: ctx.userId, endReason: "reassigned" },
    });
    await notify(tx, {
      recipientIds: [current.assigneeId],
      type: "maintenance_intervention.unassigned",
      title: `Intervention given to someone else: ${visit.reference}`,
      body: "It is no longer in your work.",
      linkPath: "/field",
    });
  }
  await tx.maintenanceAssignment.create({
    data: { interventionId: visit.id, assigneeId, assignedById: ctx.userId, internalNotes: internalNotes || null },
  });
  await tx.maintenanceIntervention.update({ where: { id: visit.id }, data: { status: "assigned" } });
  // Who carries out the visit is the company's affair: not shown to the client.
  await tx.maintenanceEvent.create({
    data: {
      requestId: visit.request.id,
      interventionId: visit.id,
      eventType: current ? "intervention_reassigned" : "intervention_assigned",
      actorId: ctx.userId,
      clientVisible: false,
      payload: { assigneeId },
    },
  });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: current ? "maintenance_intervention.reassigned" : "maintenance_intervention.assigned",
    entityType: "maintenance_intervention",
    entityId: visit.id,
    changes: { assigneeId, previousAssigneeId: current?.assigneeId ?? null },
  });
  // NTF-03: the person who gets the visit is told.
  await notify(tx, {
    recipientIds: [assigneeId],
    type: "maintenance_intervention.assigned",
    title: `New intervention: ${visit.reference}`,
    body: `${visit.request.customer.name}, ${visit.request.building.name}. ${whenText(visit.scheduledDate, timeOf(visit.scheduledTime))}.`,
    linkPath,
  });
}

// ── Moving the appointment ──

const rescheduleSchema = z.object({
  interventionId: id("Unknown visit."),
  date: z.date({ error: "Choose the new date." }),
  time: timeField,
  reason: z.string().max(2000).optional(),
});

export async function rescheduleIntervention(ctx: AccessContext, rawInput: z.input<typeof rescheduleSchema>) {
  internalOnly(ctx, "You may not change maintenance appointments.");
  const input = parseInput(rescheduleSchema, rawInput);
  const time = parsePreferredTime(input.time);

  await prisma.$transaction(async (tx) => {
    const visit = await tx.maintenanceIntervention.findUnique({
      where: { id: input.interventionId },
      select: {
        id: true,
        reference: true,
        status: true,
        scheduledDate: true,
        scheduledTime: true,
        request: { select: { id: true, reference: true, submittedById: true, leadId: true } },
        assignments: { where: { endedAt: null }, select: { assigneeId: true } },
      },
    });
    if (!visit) throw new NotFoundError();
    assertOn(ctx, "maintenance.schedule", visit.request.leadId, "You may not change maintenance appointments.");
    const previousTime = timeOf(visit.scheduledTime);
    const check = checkReschedule({
      status: visit.status,
      changed: visit.scheduledDate.getTime() !== input.date.getTime() || previousTime !== time,
      reason: input.reason,
      date: input.date,
      today: startOfToday(),
    });
    if (!check.ok) throw refused(check);
    const reason = input.reason!.trim();

    await tx.maintenanceIntervention.update({
      where: { id: visit.id },
      data: { scheduledDate: input.date, scheduledTime: timeValue(time) },
    });
    // The earlier appointment stays in the history (MHI-04).
    await tx.maintenanceScheduleChange.create({
      data: {
        requestId: visit.request.id,
        interventionId: visit.id,
        changeType: "rescheduled",
        previousDate: visit.scheduledDate,
        previousTime: visit.scheduledTime,
        newDate: input.date,
        newTime: timeValue(time),
        reason,
        actorId: ctx.userId,
      },
    });
    await tx.maintenanceEvent.create({
      data: {
        requestId: visit.request.id,
        interventionId: visit.id,
        eventType: "appointment_rescheduled",
        actorId: ctx.userId,
        clientVisible: true,
        payload: { date: input.date.toISOString().slice(0, 10), time, reason },
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_intervention.rescheduled",
      entityType: "maintenance_intervention",
      entityId: visit.id,
      changes: {
        from: { date: visit.scheduledDate.toISOString().slice(0, 10), time: previousTime },
        to: { date: input.date.toISOString().slice(0, 10), time },
        reason,
      },
    });
    const body = `New date: ${whenText(input.date, time)}. ${reason}`;
    await notify(tx, {
      recipientIds: await clientRecipientsOf(tx, visit.request.id),
      type: "maintenance_request.appointment_rescheduled",
      title: `Appointment moved: ${visit.request.reference}`,
      body,
      linkPath: `/portal/requests/${visit.request.id}`,
    });
    await notify(tx, {
      recipientIds: visit.assignments.map((assignment) => assignment.assigneeId),
      type: "maintenance_intervention.rescheduled",
      title: `Intervention moved: ${visit.reference}`,
      body,
      linkPath: `/field/interventions/${visit.id}`,
    });
  });
}

// ── Reading ──

// The people a visit can be given to: active employees who carry out maintenance.
export async function listMaintenanceAssignees(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !(can(ctx, "maintenance.assign") || can(ctx, "maintenance.lead"))) {
    throw new ForbiddenError("You may not assign maintenance visits.");
  }
  const [allowed, people] = await Promise.all([listActiveUserIdsWithPermission(prisma, "maintenance.execute"), listAssignableUsers()]);
  return people.filter((entry) => allowed.includes(entry.id)).map(({ id: userId, fullName, jobTitle }) => ({ id: userId, fullName, jobTitle }));
}

const visitSelect = {
  id: true,
  reference: true,
  status: true,
  scheduledDate: true,
  scheduledTime: true,
  instructions: true,
  priority: true,
  request: {
    select: {
      id: true,
      reference: true,
      category: true,
      urgency: true,
      description: true,
      preferredDate: true,
      elevatorId: true,
      customer: { select: { name: true } },
      building: { select: { name: true, address: true, city: true, contactName: true, contactPhone: true } },
      elevator: { select: { reference: true, elevatorType: true, manufacturer: true, model: true, status: true } },
    },
  },
} satisfies Prisma.MaintenanceInterventionSelect;

type VisitRow = Prisma.MaintenanceInterventionGetPayload<{ select: typeof visitSelect }>;

const visitFor = (row: VisitRow) => ({
  id: row.id,
  reference: row.reference,
  status: row.status,
  scheduledDate: row.scheduledDate,
  scheduledTime: timeOf(row.scheduledTime),
  instructions: row.instructions,
  priority: row.priority as InterventionPriority,
  requestId: row.request.id,
  requestReference: row.request.reference,
  category: row.request.category as RequestCategory,
  urgency: row.request.urgency as RequestUrgency,
  description: row.request.description,
  customerName: row.request.customer.name,
  buildingName: row.request.building.name,
  buildingAddress: [row.request.building.address, row.request.building.city].filter(Boolean).join(", ") || null,
  siteContact: [row.request.building.contactName, row.request.building.contactPhone].filter(Boolean).join(", ") || null,
  elevatorReference: row.request.elevator.reference,
  elevatorType: row.request.elevator.elevatorType,
  elevatorMake: [row.request.elevator.manufacturer, row.request.elevator.model].filter(Boolean).join(" ") || null,
});

// "My interventions": what the caller carries out, by appointment date (MRQ-13).
export async function listMyInterventions(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.execute")) return [];
  const rows = await prisma.maintenanceIntervention.findMany({
    where: mine(ctx),
    orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }, { reference: "asc" }],
    select: visitSelect,
  });
  return rows.map(visitFor);
}

// One visit as the person who carries it out sees it (MEX-01): the original
// request with its files, the elevator, the instructions. Not theirs: not found.
export async function getMyIntervention(ctx: AccessContext, interventionId: string) {
  if (!isUuid(interventionId)) throw new NotFoundError();
  const row = await prisma.maintenanceIntervention.findFirst({
    where: { id: interventionId, ...mine(ctx) },
    select: {
      ...visitSelect,
      startedAt: true,
      endedAt: true,
      assignments: { where: { endedAt: null }, select: { internalNotes: true, assignedAt: true, assignedBy: person } },
      request: {
        select: {
          ...visitSelect.request.select,
          attachments: {
            orderBy: { createdAt: "asc" },
            select: { file: { select: { id: true, originalName: true, mimeType: true } } },
          },
        },
      },
    },
  });
  if (!row) throw new NotFoundError();
  const assignment = row.assignments[0];
  return {
    ...visitFor(row),
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    // The report in hand, its photographs and the versions already sent (MEX-03, MEX-09).
    ...(await myReportOf(row.id)),
    // What was done before on this elevator (MEX-01).
    history: await earlierVisitsOn(row.request.elevatorId, row.id),
    preferredDate: row.request.preferredDate,
    internalNotes: assignment?.internalNotes ?? null,
    assignedAt: assignment?.assignedAt ?? null,
    assignedByName: assignment ? nameOf(assignment.assignedBy) : null,
    attachments: row.request.attachments.map((entry) => ({
      fileId: entry.file.id,
      name: entry.file.originalName,
      mimeType: entry.file.mimeType,
    })),
  };
}
