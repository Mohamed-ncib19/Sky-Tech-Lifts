import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import {
  REQUEST_CATEGORIES,
  REQUEST_CATEGORY_KEYS,
  REQUEST_URGENCIES,
  REQUEST_URGENCY_KEYS,
  REQUEST_DECISIONS,
  checkPreferredDate,
  clientReply,
  clientStatus,
  decideRequest,
  parsePreferredTime,
  type RequestCategory,
  type RequestUrgency,
} from "@/domain/maintenance-request";
import { clientBuildingScope, findPortalElevator, listPortalBuildings } from "@/modules/customers";
import { registerFileAccessRule, storeFile } from "@/modules/files";
import { notify, notifyHolders } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { OPEN_INTERVENTION_STATUSES } from "@/domain/maintenance-intervention";
import { REQUEST_LIST_STATE_KEYS, type RequestListState } from "@/domain/maintenance-request";
import { contractsCovering } from "./contracts";
import { assignmentsOf } from "./history";
import { defaultChiefId, giveToChiefIn, leadKindOf, leadOf, leads, leadSelect } from "./leads";
import { completedVisitsForClient, visitsWithReports } from "./reports";
import { dayFormat, nameOf, person, startOfToday, timeOf, timeValue, type Person } from "./shared";

// Maintenance requests (CLP-08..13, MRQ-01): what a client asks for, and what
// the administration sees of it. The request owns the question "do we accept
// this"; the visit itself (appointment, technician, report) comes with the
// interventions of Phase 5.

// A technical limit, not a business rule (docs/ASSUMPTIONS.md A-26).
const MAX_ATTACHMENTS = 10;


const validTime = (value: string | undefined) => {
  try {
    parsePreferredTime(value);
    return true;
  } catch {
    return false;
  }
};

const submitSchema = z.object({
  elevatorId: z.string().refine(isUuid, "Choose an elevator."),
  preferredDate: z.date({ error: "Choose a preferred date." }),
  preferredTime: z.string().optional().refine(validTime, "The time must look like 09:30."),
  category: z.enum(REQUEST_CATEGORY_KEYS, { error: "Choose a category." }),
  urgency: z.enum(REQUEST_URGENCY_KEYS, { error: "Choose how urgent it is." }).default("normal"),
  description: z.string().trim().min(1, "Describe the problem or the service you need.").max(5000),
});

export type SubmitRequestInput = z.input<typeof submitSchema> & {
  attachments?: { name: string; bytes: Buffer }[];
};

// ── Who sees which request ──

const seesAllRequests = (ctx: AccessContext) =>
  ctx.userType === "internal" && (can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all"));

// The filter is part of every query: a client gets the requests of their own
// customer in the buildings they are authorized for; the administration gets
// all of them; anybody else gets none.
function requestScope(ctx: AccessContext): Prisma.MaintenanceRequestWhereInput {
  if (ctx.userType === "client") return { building: clientBuildingScope(ctx) };
  if (seesAllRequests(ctx)) return {};
  // The person who carries out a visit sees the request it answers, and the
  // chief who leads it sees the request given to them.
  const carriesOut: Prisma.MaintenanceRequestWhereInput = {
    interventions: { some: { assignments: { some: { assigneeId: ctx.userId, endedAt: null } } } },
  };
  return ctx.userType === "internal" && can(ctx, "maintenance.lead") ? { OR: [carriesOut, { leadId: ctx.userId }] } : carriesOut;
}

function assertSeesAllRequests(ctx: AccessContext) {
  if (!seesAllRequests(ctx)) throw new ForbiddenError("You may not see maintenance requests.");
}

// ── Submitting (client portal) ──

export async function submitMaintenanceRequest(ctx: AccessContext, rawInput: SubmitRequestInput) {
  if (ctx.userType !== "client" || !can(ctx, "maintenance.request.submit")) {
    throw new ForbiddenError("Maintenance requests are submitted from the client portal.");
  }
  const { attachments = [], ...fields } = rawInput;
  const input = parseInput(submitSchema, fields);
  const dateCheck = checkPreferredDate(input.preferredDate, startOfToday());
  if (!dateCheck.ok) throw new ValidationError(dateCheck.code, dateCheck.message);
  if (attachments.length > MAX_ATTACHMENTS) {
    throw new ValidationError("too_many_attachments", `Add at most ${MAX_ATTACHMENTS} files.`);
  }
  const preferredTime = parsePreferredTime(input.preferredTime);

  // Only an elevator of the caller's own buildings is found. Anything else
  // looks exactly like an elevator that does not exist.
  const place = await findPortalElevator(prisma, ctx, input.elevatorId);
  if (!place) throw new NotFoundError();

  const files: { id: string }[] = [];
  for (const attachment of attachments) files.push(await storeFile(ctx, attachment));

  return prisma.$transaction(async (tx) => {
    const reference = await nextReference(tx, "MR", { width: 4 });
    const request = await tx.maintenanceRequest.create({
      data: {
        reference,
        customerId: place.customerId,
        buildingId: place.id,
        elevatorId: input.elevatorId,
        source: "client",
        submittedById: ctx.userId,
        category: input.category,
        urgency: input.urgency,
        description: input.description,
        preferredDate: input.preferredDate,
        preferredTime: timeValue(preferredTime),
        attachments: { create: files.map((file) => ({ fileId: file.id, uploadedById: ctx.userId })) },
        events: { create: { eventType: "request_submitted", actorId: ctx.userId, clientVisible: true } },
      },
      select: { id: true, reference: true, preferredDate: true, status: true, customer: { select: { name: true } } },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_request.submitted",
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { reference, elevatorId: input.elevatorId, category: input.category, urgency: input.urgency },
    });
    // NTF-02: the people who decide on requests learn of it at once.
    await notifyHolders(tx, "maintenance.request.review", {
      type: "maintenance_request.submitted",
      title: `New maintenance request: ${reference}`,
      body: `${request.customer.name}, ${place.name}. ${REQUEST_CATEGORIES[input.category]}, urgency ${REQUEST_URGENCIES[input.urgency].toLowerCase()}.`,
      linkPath: `/admin/maintenance/${request.id}`,
    });
    // NTF-04: the client is told the request was received.
    await notify(tx, {
      recipientIds: [ctx.userId],
      type: "maintenance_request.received",
      title: `Request received: ${reference}`,
      body: "We review it and confirm the appointment. Your preferred date is not an appointment yet.",
      linkPath: `/portal/requests/${request.id}`,
    });
    return { id: request.id, reference: request.reference, preferredDate: request.preferredDate, status: request.status };
  });
}

// ── Deciding (administration) and answering (client) ──

const textSchema = (message: string) => z.string().trim().min(1, message).max(5000);

const decisionSchema = z.object({
  requestId: z.string().refine(isUuid, "Unknown request."),
  decision: z.enum(REQUEST_DECISIONS, { error: "Choose a decision." }),
  text: z.string().trim().max(5000).optional(),
  // On approval: the chief who leads the work. Left out: the default chief
  // of its kind; empty: no chief, the administration plans it.
  leadId: z.string().optional(),
});

function assertReviewsRequests(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.request.review")) {
    throw new ForbiddenError("You may not decide on maintenance requests.");
  }
}

// Moves a request from the status it was read in to the next one. When
// somebody else decided in between, nothing is changed.
async function moveRequest(tx: Tx, requestId: string, from: string, data: Prisma.MaintenanceRequestUpdateManyMutationInput) {
  const moved = await tx.maintenanceRequest.updateMany({ where: { id: requestId, status: from }, data });
  if (moved.count === 0) throw new ValidationError("request_already_decided", "This request has just been changed by somebody else. Open it again.");
}

// What the client is told about each decision (NTF-04). The body holds only
// what the client may read: the reason of a rejection, the question asked.
const DECISION_EFFECT = {
  approve: { event: "request_approved", notice: "approved", title: "Request approved", audit: "maintenance_request.approved" },
  reject: { event: "request_rejected", notice: "rejected", title: "Request rejected", audit: "maintenance_request.rejected" },
  request_info: { event: "info_requested", notice: "info_requested", title: "More information needed", audit: "maintenance_request.info_requested" },
} as const;

// Approve, reject (with the reason) or ask the client a question (MRQ-04..06).
export async function decideMaintenanceRequest(ctx: AccessContext, rawInput: z.input<typeof decisionSchema>) {
  assertReviewsRequests(ctx);
  const input = parseInput(decisionSchema, rawInput);
  const effect = DECISION_EFFECT[input.decision];

  return prisma.$transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findUnique({
      where: { id: input.requestId },
      select: { id: true, reference: true, status: true, submittedById: true, category: true, leadId: true },
    });
    if (!request) throw new NotFoundError();
    const outcome = decideRequest(request.status, input.decision, input.text);
    if (!outcome.ok) throw new ValidationError(outcome.code, outcome.message);
    const text = input.text?.trim() || null;

    await moveRequest(tx, request.id, request.status, {
      status: outcome.status,
      ...(input.decision === "reject" ? { rejectionReason: text } : {}),
    });
    if (input.decision === "request_info") {
      await tx.maintenanceRequestMessage.create({
        data: { requestId: request.id, authorId: ctx.userId, visibility: "client", body: text! },
      });
    }
    await tx.maintenanceEvent.create({
      data: { requestId: request.id, eventType: effect.event, actorId: ctx.userId, clientVisible: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: effect.audit,
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { from: request.status, to: outcome.status, ...(text ? { text } : {}) },
    });
    await notify(tx, {
      recipientIds: [request.submittedById],
      type: `maintenance_request.${effect.notice}`,
      title: `${effect.title}: ${request.reference}`,
      body: input.decision === "approve" ? "We will confirm the appointment date." : text!,
      linkPath: `/portal/requests/${request.id}`,
    });
    // Approved, the work goes to its chief, who plans it from here.
    if (input.decision === "approve") {
      const leadId = input.leadId === undefined ? await defaultChiefId(tx, leadKindOf(request.category)) : input.leadId || null;
      await giveToChiefIn(tx, ctx.userId, request, leadId);
    }
    return { status: outcome.status };
  });
}

const replySchema = z.object({
  requestId: z.string().refine(isUuid, "Unknown request."),
  body: z.string().max(5000),
});

// The client answers the question asked on one of their requests (CLP-13).
export async function replyToMaintenanceRequest(ctx: AccessContext, rawInput: z.input<typeof replySchema>) {
  if (ctx.userType !== "client") throw new ForbiddenError("Only the client answers a question on a request.");
  const scope = { building: clientBuildingScope(ctx) };
  const input = parseInput(replySchema, rawInput);

  return prisma.$transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findFirst({
      where: { id: input.requestId, ...scope },
      select: { id: true, reference: true, status: true },
    });
    if (!request) throw new NotFoundError();
    const outcome = clientReply(request.status, input.body);
    if (!outcome.ok) throw new ValidationError(outcome.code, outcome.message);
    const body = input.body.trim();

    await moveRequest(tx, request.id, request.status, { status: outcome.status });
    await tx.maintenanceRequestMessage.create({ data: { requestId: request.id, authorId: ctx.userId, visibility: "client", body } });
    await tx.maintenanceEvent.create({
      data: { requestId: request.id, eventType: "client_replied", actorId: ctx.userId, clientVisible: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_request.client_replied",
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { from: request.status, to: outcome.status },
    });
    await notifyHolders(tx, "maintenance.request.review", {
      type: "maintenance_request.client_replied",
      title: `Client answered: ${request.reference}`,
      body,
      linkPath: `/admin/maintenance/${request.id}`,
    });
    return { status: outcome.status };
  });
}

const noteSchema = z.object({
  requestId: z.string().refine(isUuid, "Unknown request."),
  body: textSchema("Write the note."),
});

// A note for colleagues (MRQ-10). It is stored apart from what the client
// reads and no query of the portal ever selects it.
export async function addInternalNote(ctx: AccessContext, rawInput: z.input<typeof noteSchema>) {
  assertReviewsRequests(ctx);
  const input = parseInput(noteSchema, rawInput);
  await prisma.$transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findUnique({ where: { id: input.requestId }, select: { id: true } });
    if (!request) throw new NotFoundError();
    const note = await tx.maintenanceRequestMessage.create({
      data: { requestId: request.id, authorId: ctx.userId, visibility: "internal", body: input.body },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_request.internal_note_added",
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { messageId: note.id },
    });
  });
}

// ── Reading ──


const listSelect = {
  id: true,
  reference: true,
  category: true,
  urgency: true,
  status: true,
  source: true,
  preferredDate: true,
  preferredTime: true,
  createdAt: true,
  customer: { select: { id: true, name: true } },
  building: { select: { id: true, name: true } },
  elevator: { select: { id: true, reference: true, elevatorType: true } },
  submittedBy: person,
  // The latest visit: the appointment and who carries it out.
  interventions: {
    where: { status: { not: "cancelled" } },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
      id: true,
      reference: true,
      status: true,
      scheduledDate: true,
      scheduledTime: true,
      instructions: true,
      priority: true,
      assignments: { where: { endedAt: null }, select: { assigneeId: true, internalNotes: true, assignee: person } },
    },
  },
} satisfies Prisma.MaintenanceRequestSelect;

type ListRow = Prisma.MaintenanceRequestGetPayload<{ select: typeof listSelect }>;

const placeOf = (row: ListRow) => ({
  id: row.id,
  reference: row.reference,
  category: row.category as RequestCategory,
  urgency: row.urgency as RequestUrgency,
  // "client": asked by the client. "contract": planned by the company itself.
  source: row.source,
  plannedByCompany: row.source !== "client",
  preferredDate: row.preferredDate,
  preferredTime: timeOf(row.preferredTime),
  createdAt: row.createdAt,
  customerId: row.customer.id,
  customerName: row.customer.name,
  buildingId: row.building.id,
  buildingName: row.building.name,
  elevatorId: row.elevator.id,
  elevatorReference: row.elevator.reference,
  elevatorType: row.elevator.elevatorType,
  submittedByName: nameOf(row.submittedBy),
});

// The confirmed appointment, a fact of its own next to the preferred date (MRQ-11).
const appointmentOf = (row: ListRow) => {
  const visit = row.interventions[0];
  return visit ? { date: visit.scheduledDate, time: timeOf(visit.scheduledTime) } : null;
};

// The visit as the administration sees it, with who carries it out.
const visitOf = (row: ListRow) => {
  const visit = row.interventions[0];
  if (!visit) return null;
  const assignment = visit.assignments[0];
  return {
    id: visit.id,
    reference: visit.reference,
    status: visit.status,
    scheduledDate: visit.scheduledDate,
    scheduledTime: timeOf(visit.scheduledTime),
    instructions: visit.instructions,
    priority: visit.priority,
    assigneeId: assignment?.assigneeId ?? null,
    assigneeName: assignment ? nameOf(assignment.assignee) : null,
    internalNotes: assignment?.internalNotes ?? null,
  };
};

// What a client is shown: the status in their words and the appointment once
// one is confirmed. The preferred date is a wish and is never presented as an
// appointment (CLP-10); who carries out the visit is not part of this.
const forClient = (row: ListRow) => ({
  ...placeOf(row),
  // A visit the company planned itself: the employee who planned it is not named.
  submittedByName: row.source === "client" ? nameOf(row.submittedBy) : null,
  status: clientStatus({ request: row.status, intervention: row.interventions[0]?.status }),
  appointment: appointmentOf(row),
});

const newestFirst = [{ createdAt: "desc" }, { reference: "desc" }] satisfies Prisma.MaintenanceRequestOrderByWithRelationInput[];

const detailSelect = {
  ...listSelect,
  description: true,
  rejectionReason: true,
  attachments: {
    orderBy: { createdAt: "asc" },
    select: { id: true, file: { select: { id: true, originalName: true, mimeType: true } } },
  },
} satisfies Prisma.MaintenanceRequestSelect;

type DetailRow = Prisma.MaintenanceRequestGetPayload<{ select: typeof detailSelect }>;

const attachmentsOf = (row: DetailRow) =>
  row.attachments.map((entry) => ({ fileId: entry.file.id, name: entry.file.originalName, mimeType: entry.file.mimeType }));

const reasonIn = (payload: unknown) =>
  payload && typeof payload === "object" && "reason" in payload && typeof payload.reason === "string" ? payload.reason : null;

const personWithType = { select: { userType: true, ...person.select } } as const;

// A client is shown the names of people of their own company, never the
// names of employees (CLP-05).
const nameFor = (user: (Person & { userType: string }) | null, forClient: boolean) =>
  forClient && user?.userType !== "client" ? null : nameOf(user);

function eventsOf(requestId: string, forClient: boolean) {
  return prisma.maintenanceEvent
    .findMany({
      where: { requestId, ...(forClient ? { clientVisible: true } : {}) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, eventType: true, createdAt: true, payload: true, actor: personWithType },
    })
    .then((rows) =>
      rows.map((row) => ({
        id: row.id,
        type: row.eventType,
        at: row.createdAt,
        actorName: nameFor(row.actor, forClient),
        // The reason of a moved appointment, which the client is told anyway.
        note: reasonIn(row.payload),
      })),
    );
}

// What was written on a request. The portal asks for "client" only: internal
// notes are filtered out by the query itself.
async function messagesOf(requestId: string, visibility: "client" | "internal", forClient = false) {
  const rows = await prisma.maintenanceRequestMessage.findMany({
    where: { requestId, visibility },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, body: true, createdAt: true, author: personWithType },
  });
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    at: row.createdAt,
    authorName: nameFor(row.author, forClient),
    fromClient: row.author.userType === "client",
  }));
}

// The caller's own requests (client portal), newest first.
export async function listPortalRequests(ctx: AccessContext) {
  const rows = await prisma.maintenanceRequest.findMany({
    where: { building: clientBuildingScope(ctx) },
    orderBy: newestFirst,
    select: listSelect,
  });
  return rows.map(forClient);
}

// One request as its client sees it. Outside the caller's scope: not found.
export async function getPortalRequest(ctx: AccessContext, requestId: string) {
  const scope = { building: clientBuildingScope(ctx) };
  if (!isUuid(requestId)) throw new NotFoundError();
  const row = await prisma.maintenanceRequest.findFirst({ where: { id: requestId, ...scope }, select: detailSelect });
  if (!row) throw new NotFoundError();
  return {
    ...forClient(row),
    description: row.description,
    rejectionReason: row.rejectionReason,
    attachments: attachmentsOf(row),
    events: await eventsOf(row.id, true),
    messages: await messagesOf(row.id, "client", true),
    // The completed visits, as far as a client reads them.
    visits: await completedVisitsForClient(row.id),
  };
}

// The figures of the portal home (CLP-07). Appointments, completed visits and
// history are added with the interventions.
export async function getPortalOverview(ctx: AccessContext) {
  const scope = { building: clientBuildingScope(ctx) };
  const [buildings, pendingRequests, activeRequests] = await Promise.all([
    listPortalBuildings(ctx),
    prisma.maintenanceRequest.count({ where: { ...scope, status: { in: ["pending_admin_review", "info_requested"] } } }),
    prisma.maintenanceRequest.count({ where: { ...scope, status: { notIn: ["rejected", "cancelled", "closed"] } } }),
  ]);
  const elevators = buildings.flatMap((building) => building.elevators);
  return {
    buildings: buildings.length,
    elevators: elevators.length,
    installedElevators: elevators.filter((elevator) => INSTALLED.has(elevator.status)).length,
    pendingRequests,
    activeRequests,
  };
}

// An elevator counts as installed once it is in service (or was, and is now stopped for repair).
const INSTALLED = new Set(["operational", "under_maintenance", "out_of_service"]);

// Every request, for the administration (MRQ-01), newest first.
const optionalId = z.string().refine(isUuid, "Unknown filter value.").optional();
const listFilterSchema = z.object({
  state: z.enum(REQUEST_LIST_STATE_KEYS).optional(),
  customerId: optionalId,
  buildingId: optionalId,
  // The person who carries out a visit of the request.
  assigneeId: optionalId,
  // What the request is about (from the dashboard's breakdown by kind).
  category: z.enum(REQUEST_CATEGORY_KEYS).optional(),
  // The day the request was sent, both ends included.
  from: z.date().optional(),
  to: z.date().optional(),
});
export type MaintenanceListFilter = z.input<typeof listFilterSchema>;

const STATE_FILTER: Record<RequestListState, Prisma.MaintenanceRequestWhereInput> = {
  pending: { status: { in: ["pending_admin_review", "info_requested"] } },
  approved: { status: "approved", interventions: { none: { status: { not: "cancelled" } } } },
  scheduled: { interventions: { some: { status: "scheduled" } } },
  assigned: { interventions: { some: { status: { in: ["assigned", "in_progress", "pending_admin_validation", "correction_requested"] } } } },
  completed: { status: "closed" },
  rejected: { status: "rejected" },
};

const MAX_LIST_ROWS = 200;

// The central list (MRQ-01), newest first, narrowed by the filters (MRQ-02).
export async function listMaintenanceRequests(ctx: AccessContext, rawFilter: MaintenanceListFilter = {}) {
  assertSeesAllRequests(ctx);
  const filter = parseInput(listFilterSchema, rawFilter);
  const dayAfter = filter.to ? new Date(filter.to.getTime() + 86_400_000) : undefined;
  const where: Prisma.MaintenanceRequestWhereInput = {
    AND: [
      filter.state ? STATE_FILTER[filter.state] : {},
      filter.assigneeId ? { interventions: { some: { assignments: { some: { assigneeId: filter.assigneeId, endedAt: null } } } } } : {},
    ],
    customerId: filter.customerId,
    buildingId: filter.buildingId,
    category: filter.category,
    createdAt: filter.from || dayAfter ? { gte: filter.from, lt: dayAfter } : undefined,
  };
  const rows = await prisma.maintenanceRequest.findMany({ where, orderBy: newestFirst, take: MAX_LIST_ROWS, select: listSelect });
  return rows.map((row) => ({ ...placeOf(row), status: row.status, visit: visitOf(row) }));
}

// What the filters offer: the clients, buildings and people that appear in requests.
export async function listMaintenanceFilterOptions(ctx: AccessContext) {
  assertSeesAllRequests(ctx);
  const [customers, buildings, people] = await Promise.all([
    prisma.maintenanceRequest.findMany({ distinct: ["customerId"], select: { customer: { select: { id: true, name: true } } } }),
    prisma.maintenanceRequest.findMany({
      distinct: ["buildingId"],
      select: { building: { select: { id: true, name: true, customerId: true } } },
    }),
    prisma.maintenanceAssignment.findMany({ distinct: ["assigneeId"], select: { assigneeId: true, assignee: person } }),
  ]);
  const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
  return {
    customers: customers.map((row) => row.customer).sort(byName),
    buildings: buildings.map((row) => row.building).sort(byName),
    people: people.map((row) => ({ id: row.assigneeId, name: nameOf(row.assignee) ?? "Unknown" })).sort(byName),
  };
}

// One request for the administration, or for the chief who leads it.
export async function getMaintenanceRequest(ctx: AccessContext, requestId: string) {
  if (!isUuid(requestId)) throw new NotFoundError();
  if (!seesAllRequests(ctx) && !(ctx.userType === "internal" && can(ctx, "maintenance.lead"))) {
    throw new ForbiddenError("You may not see maintenance requests.");
  }
  const row = await prisma.maintenanceRequest.findUnique({ where: { id: requestId }, select: {
      ...detailSelect,
      ...leadSelect,
      period: true,
      building: { select: { id: true, name: true, address: true, city: true, contactName: true, contactPhone: true } },
      elevator: { select: { id: true, reference: true, elevatorType: true, serialNumber: true, manufacturer: true, model: true } },
    },
  });
  if (!row || !(seesAllRequests(ctx) || leads(ctx, row.leadId))) throw new NotFoundError();
  return {
    ...placeOf(row),
    // Who leads the work, and whether that is the caller.
    lead: leadOf(row),
    leadKind: leadKindOf(row.category),
    youLead: leads(ctx, row.leadId),
    period: row.period,
    // Where to go and who to call there, and the elevator as the technician will find it.
    siteAddress: [row.building.address, row.building.city].filter(Boolean).join(", ") || null,
    siteContact: [row.building.contactName, row.building.contactPhone].filter(Boolean).join(", ") || null,
    elevatorSerial: row.elevator.serialNumber,
    elevatorMake: [row.elevator.manufacturer, row.elevator.model].filter(Boolean).join(" ") || null,
    status: row.status,
    description: row.description,
    rejectionReason: row.rejectionReason,
    attachments: attachmentsOf(row),
    events: await eventsOf(row.id, false),
    messages: await messagesOf(row.id, "client"),
    internalNotes: await messagesOf(row.id, "internal"),
    visit: visitOf(row),
    schedule: await scheduleOf(row.id),
    // Every visit of the request with the reports sent for it.
    visits: await visitsWithReports(row.id),
    // Who was given the visits, by whom and until when (MHI-01).
    assignments: await assignmentsOf(row.id),
    // The maintenance contracts that cover the elevator (MRQ-03).
    contracts: await contractsCovering(row.elevator.id),
  };
}

// Every appointment that was confirmed or moved, oldest first (MHI-04).
async function scheduleOf(requestId: string) {
  const rows = await prisma.maintenanceScheduleChange.findMany({
    where: { requestId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      changeType: true,
      previousDate: true,
      previousTime: true,
      newDate: true,
      newTime: true,
      reason: true,
      createdAt: true,
      actor: person,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.changeType,
    previousDate: row.previousDate,
    previousTime: timeOf(row.previousTime),
    newDate: row.newDate,
    newTime: timeOf(row.newTime),
    reason: row.reason,
    at: row.createdAt,
    actorName: nameOf(row.actor),
  }));
}

const URGENCY_RANK: Record<string, number> = { emergency: 0, high: 1, normal: 2, low: 3 };

// Requests waiting for a decision the caller may take: most urgent first, then oldest.
export async function listRequestsToReview(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.request.review")) return [];
  const rows = await prisma.maintenanceRequest.findMany({
    where: { status: "pending_admin_review" },
    orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
    select: listSelect,
  });
  return rows
    .map(placeOf)
    .sort((a, b) => (URGENCY_RANK[a.urgency] ?? 9) - (URGENCY_RANK[b.urgency] ?? 9));
}

export const formatRequestDay = (date: Date) => dayFormat.format(date);

// What waits after the decision: approved requests without an appointment (for
// people who schedule) and visits nobody carries out yet (for people who assign).
export async function listMaintenanceToPlan(ctx: AccessContext) {
  const internal = ctx.userType === "internal";
  const [toSchedule, toAssign] = await Promise.all([
    internal && can(ctx, "maintenance.schedule")
      ? prisma.maintenanceRequest.findMany({
          where: { status: "approved", interventions: { none: { status: { in: [...OPEN_INTERVENTION_STATUSES, "completed"] } } } },
          orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
          select: listSelect,
        })
      : [],
    internal && can(ctx, "maintenance.assign")
      ? prisma.maintenanceRequest.findMany({
          where: { interventions: { some: { status: "scheduled" } } },
          orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
          select: listSelect,
        })
      : [],
  ]);
  return {
    toSchedule: toSchedule.map(placeOf),
    toAssign: toAssign.map((row) => ({ ...placeOf(row), visit: visitOf(row)! })),
  };
}

// A file attached to a request opens for whoever may see that request.
registerFileAccessRule(async (ctx, fileId) => {
  const attachment = await prisma.maintenanceRequestAttachment.findFirst({
    where: { fileId, request: requestScope(ctx) },
    select: { id: true },
  });
  return attachment !== null;
});

// ── Figures (dashboard) ──

// How many requests stand in each state of the administration's list, how
// urgent the open ones are, and how many came in each of the last 12 weeks
// (oldest first, this week last). Same visibility as the list.
export async function getMaintenanceFigures(ctx: AccessContext, weeks = 12) {
  assertSeesAllRequests(ctx);
  const span = Math.min(Math.max(Math.trunc(weeks) || 12, 1), 52);
  const openStates: RequestListState[] = ["pending", "approved", "scheduled", "assigned"];
  const startOfToday = new Date(new Date().toISOString().slice(0, 10));
  // Weeks start on Monday.
  const monday = new Date(startOfToday.getTime() - ((startOfToday.getUTCDay() + 6) % 7) * 86_400_000);
  const firstWeek = new Date(monday.getTime() - (span - 1) * 7 * 86_400_000);
  const [states, urgency, intake] = await Promise.all([
    Promise.all(REQUEST_LIST_STATE_KEYS.map((state) => prisma.maintenanceRequest.count({ where: STATE_FILTER[state] }))),
    prisma.maintenanceRequest.groupBy({
      by: ["urgency"],
      where: { OR: openStates.map((state) => STATE_FILTER[state]) },
      _count: { _all: true },
    }),
    prisma.maintenanceRequest.findMany({ where: { createdAt: { gte: firstWeek } }, select: { createdAt: true } }),
  ]);
  const perWeek = Array.from({ length: span }, (_, i) => ({ weekOf: new Date(firstWeek.getTime() + i * 7 * 86_400_000), count: 0 }));
  for (const row of intake) {
    const index = Math.floor((row.createdAt.getTime() - firstWeek.getTime()) / (7 * 86_400_000));
    if (index >= 0 && index < span) perWeek[index].count += 1;
  }
  const byState = Object.fromEntries(REQUEST_LIST_STATE_KEYS.map((state, i) => [state, states[i]])) as Record<RequestListState, number>;
  return {
    byState,
    open: openStates.reduce((total, state) => total + byState[state], 0),
    openByUrgency: Object.fromEntries(urgency.map((row) => [row.urgency, row._count._all])) as Partial<Record<RequestUrgency, number>>,
    intake: perWeek,
  };
}

// ── The work of a chief ──

const WAITING_ON_TECHNICIAN = new Set(["assigned", "in_progress", "correction_requested"]);

// The open requests given to the caller, by what they wait for: a date, a
// technician, the technician's work, the chief's approval of the report.
export async function listLedWork(ctx: AccessContext) {
  const empty = { toSchedule: [], toAssign: [], inProgress: [], toApprove: [] };
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.lead")) return empty;
  const rows = await prisma.maintenanceRequest.findMany({
    where: { leadId: ctx.userId, status: "approved" },
    orderBy: [{ preferredDate: "asc" }, { reference: "asc" }],
    select: { ...listSelect, period: true },
  });
  const work = rows.map((row) => ({ ...placeOf(row), period: row.period, visit: visitOf(row) }));
  return {
    toSchedule: work.filter((row) => !row.visit),
    toAssign: work.filter((row) => row.visit?.status === "scheduled"),
    inProgress: work.filter((row) => row.visit && WAITING_ON_TECHNICIAN.has(row.visit.status)),
    toApprove: work.filter((row) => row.visit?.status === "pending_admin_validation"),
  };
}
