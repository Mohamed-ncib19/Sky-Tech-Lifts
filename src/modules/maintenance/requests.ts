import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import {
  REQUEST_CATEGORIES,
  REQUEST_CATEGORY_KEYS,
  REQUEST_URGENCIES,
  REQUEST_URGENCY_KEYS,
  checkPreferredDate,
  clientStatus,
  parsePreferredTime,
  type RequestCategory,
  type RequestUrgency,
} from "@/domain/maintenance-request";
import { clientBuildingScope, findPortalElevator, listPortalBuildings } from "@/modules/customers";
import { registerFileAccessRule, storeFile } from "@/modules/files";
import { notifyHolders } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";

// Maintenance requests (CLP-08..13, MRQ-01): what a client asks for, and what
// the administration sees of it. The request owns the question "do we accept
// this"; the visit itself (appointment, technician, report) comes with the
// interventions of Phase 5.

// A technical limit, not a business rule (docs/ASSUMPTIONS.md A-26).
const MAX_ATTACHMENTS = 10;

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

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
  return seesAllRequests(ctx) ? {} : { id: { in: [] } };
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
        preferredTime: preferredTime ? new Date(`1970-01-01T${preferredTime}:00Z`) : null,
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
    return { id: request.id, reference: request.reference, preferredDate: request.preferredDate, status: request.status };
  });
}

// ── Reading ──

const person = { select: { employeeProfile: { select: { fullName: true } }, clientUser: { select: { fullName: true } } } } as const;
type Person = { employeeProfile: { fullName: string } | null; clientUser: { fullName: string } | null } | null;
const nameOf = (user: Person) => user?.employeeProfile?.fullName ?? user?.clientUser?.fullName ?? null;
const timeOf = (value: Date | null) => (value ? value.toISOString().slice(11, 16) : null);

const listSelect = {
  id: true,
  reference: true,
  category: true,
  urgency: true,
  status: true,
  preferredDate: true,
  preferredTime: true,
  createdAt: true,
  customer: { select: { id: true, name: true } },
  building: { select: { id: true, name: true } },
  elevator: { select: { id: true, reference: true, elevatorType: true } },
  submittedBy: person,
} satisfies Prisma.MaintenanceRequestSelect;

type ListRow = Prisma.MaintenanceRequestGetPayload<{ select: typeof listSelect }>;

const placeOf = (row: ListRow) => ({
  id: row.id,
  reference: row.reference,
  category: row.category as RequestCategory,
  urgency: row.urgency as RequestUrgency,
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

// What a client is shown. There is no visit before Phase 5, so no appointment:
// the preferred date is a wish and is never presented as one (CLP-10).
const forClient = (row: ListRow) => ({
  ...placeOf(row),
  status: clientStatus({ request: row.status }),
  appointment: null as Date | null,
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

function eventsOf(requestId: string, clientOnly: boolean) {
  return prisma.maintenanceEvent
    .findMany({
      where: { requestId, ...(clientOnly ? { clientVisible: true } : {}) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, eventType: true, createdAt: true, actor: person },
    })
    .then((rows) => rows.map((row) => ({ id: row.id, type: row.eventType, at: row.createdAt, actorName: nameOf(row.actor) })));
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
export async function listMaintenanceRequests(ctx: AccessContext) {
  assertSeesAllRequests(ctx);
  const rows = await prisma.maintenanceRequest.findMany({ orderBy: newestFirst, select: listSelect });
  return rows.map((row) => ({ ...placeOf(row), status: row.status }));
}

export async function getMaintenanceRequest(ctx: AccessContext, requestId: string) {
  assertSeesAllRequests(ctx);
  if (!isUuid(requestId)) throw new NotFoundError();
  const row = await prisma.maintenanceRequest.findUnique({ where: { id: requestId }, select: detailSelect });
  if (!row) throw new NotFoundError();
  return {
    ...placeOf(row),
    status: row.status,
    description: row.description,
    rejectionReason: row.rejectionReason,
    attachments: attachmentsOf(row),
    events: await eventsOf(row.id, false),
  };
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

// A file attached to a request opens for whoever may see that request.
registerFileAccessRule(async (ctx, fileId) => {
  const attachment = await prisma.maintenanceRequestAttachment.findFirst({
    where: { fileId, request: requestScope(ctx) },
    select: { id: true },
  });
  return attachment !== null;
});
