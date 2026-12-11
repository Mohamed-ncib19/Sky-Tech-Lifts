import { z } from "zod";
import {
  INSPECTION_CATEGORIES,
  checkContractDates,
  checkInspection,
  contractState,
  type InspectionCategory,
} from "@/domain/maintenance-contract";
import { INTERVENTION_PRIORITY_KEYS } from "@/domain/maintenance-intervention";
import { REQUEST_CATEGORIES, parsePreferredTime } from "@/domain/maintenance-request";
import { listElevatorsOfCustomerIn } from "@/modules/customers";
import { notify } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { scheduleIn } from "./interventions";
import { leadOf, leadSelect } from "./leads";
import { clientRecipientsOf } from "./recipients";
import { nameOf, person, seesAllMaintenance, startOfToday, timeOf, timeValue, whenText } from "./shared";

// Maintenance contracts and the inspections planned under them (Module H,
// MNT-01). A contract names a customer, the elevators it covers and its dates;
// it carries no price (docs/ASSUMPTIONS.md Q-04). It is never deleted: it runs
// to its last day or is ended early with a reason.
//
// An inspection the company plans itself is an ordinary maintenance request,
// already approved, with its appointment: it is then carried out, reported and
// validated like any visit. A contract with a maintenance chief, or opened
// for a finished installation project, also gets its visits every month
// (monthly.ts); the others are planned by hand.

const id = (message: string) => z.string().refine(isUuid, message);
const refused = (check: { code: string; message: string }) => new ValidationError(check.code, check.message);

function assertManages(ctx: AccessContext) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.contract.manage")) {
    throw new ForbiddenError("You may not manage maintenance contracts.");
  }
}

function assertSees(ctx: AccessContext) {
  if (!seesAllMaintenance(ctx)) throw new ForbiddenError("You may not see maintenance contracts.");
}

// ── Creating and ending ──

const createSchema = z.object({
  customerId: id("Unknown customer."),
  elevatorIds: z.array(id("Unknown elevator.")).min(1, "Choose at least one elevator.").max(500),
  startDate: z.date({ error: "Choose the first day of the contract." }),
  endDate: z.date().optional(),
  terms: z.string().trim().max(10_000).optional(),
});

export async function createContract(ctx: AccessContext, rawInput: z.input<typeof createSchema>) {
  assertManages(ctx);
  const input = parseInput(createSchema, rawInput);
  const elevatorIds = [...new Set(input.elevatorIds)];
  const dates = checkContractDates(input.startDate, input.endDate ?? null);
  if (!dates.ok) throw refused(dates);

  return prisma.$transaction(async (tx) => {
    // Only elevators of this customer are accepted.
    const own = new Set((await listElevatorsOfCustomerIn(tx, input.customerId)).map((elevator) => elevator.id));
    if (!elevatorIds.every((elevatorId) => own.has(elevatorId))) {
      throw new ValidationError("elevator_not_of_customer", "Choose elevators of this customer only.");
    }
    const reference = await nextReference(tx, "MC", { width: 4 });
    const contract = await tx.maintenanceContract.create({
      data: {
        reference,
        customerId: input.customerId,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        terms: input.terms || null,
        createdById: ctx.userId,
        elevators: { create: elevatorIds.map((elevatorId) => ({ elevatorId })) },
      },
      select: { id: true, reference: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_contract.created",
      entityType: "maintenance_contract",
      entityId: contract.id,
      changes: {
        reference,
        customerId: input.customerId,
        elevatorIds,
        startDate: input.startDate.toISOString().slice(0, 10),
        endDate: input.endDate?.toISOString().slice(0, 10) ?? null,
      },
    });
    return contract;
  });
}

const endSchema = z.object({
  contractId: id("Unknown contract."),
  reason: z.string().trim().min(1, "Say why the contract ends.").max(2000),
});

export async function endContract(ctx: AccessContext, rawInput: z.input<typeof endSchema>) {
  assertManages(ctx);
  const input = parseInput(endSchema, rawInput);
  await prisma.$transaction(async (tx) => {
    const contract = await tx.maintenanceContract.findUnique({ where: { id: input.contractId }, select: { id: true, endedAt: true } });
    if (!contract) throw new NotFoundError();
    // The condition is part of the update: two people ending it at once end it once.
    const ended = await tx.maintenanceContract.updateMany({
      where: { id: contract.id, endedAt: null },
      data: { endedAt: new Date(), endedById: ctx.userId, endReason: input.reason },
    });
    if (ended.count === 0) throw new ValidationError("contract_ended", "This contract was already ended.");
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_contract.ended",
      entityType: "maintenance_contract",
      entityId: contract.id,
      changes: { reason: input.reason },
    });
  });
}

// What the "new contract" form offers: the customer's elevators.
export async function listContractElevators(ctx: AccessContext, customerId: string) {
  assertManages(ctx);
  if (!isUuid(customerId)) throw new NotFoundError();
  return listElevatorsOfCustomerIn(prisma, customerId);
}

// ── Reading ──

const stateOf = (row: { startDate: Date; endDate: Date | null; endedAt: Date | null }) => contractState(row, startOfToday());

// Every contract, by customer then by first day.
export async function listContracts(ctx: AccessContext) {
  assertSees(ctx);
  const rows = await prisma.maintenanceContract.findMany({
    orderBy: [{ customer: { name: "asc" } }, { startDate: "asc" }, { reference: "asc" }],
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      endedAt: true,
      customer: { select: { id: true, name: true } },
      ...leadSelect,
      _count: { select: { elevators: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    customerId: row.customer.id,
    customerName: row.customer.name,
    startDate: row.startDate,
    endDate: row.endDate,
    state: stateOf(row),
    elevatorCount: row._count.elevators,
    leadName: leadOf(row)?.name ?? null,
  }));
}

export async function getContract(ctx: AccessContext, contractId: string) {
  assertSees(ctx);
  if (!isUuid(contractId)) throw new NotFoundError();
  const row = await prisma.maintenanceContract.findUnique({
    where: { id: contractId },
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      terms: true,
      endedAt: true,
      endReason: true,
      createdAt: true,
      projectId: true,
      ...leadSelect,
      customer: { select: { id: true, name: true } },
      createdBy: person,
      endedBy: person,
      elevators: {
        orderBy: { elevator: { reference: "asc" } },
        select: { elevator: { select: { id: true, reference: true, elevatorType: true, building: { select: { name: true } } } } },
      },
      // The inspections planned under it, the next ones first.
      requests: {
        orderBy: [{ preferredDate: "desc" }, { reference: "desc" }],
        select: {
          id: true,
          reference: true,
          category: true,
          status: true,
          elevator: { select: { reference: true } },
          interventions: {
            where: { status: { not: "cancelled" } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { reference: true, status: true, scheduledDate: true, scheduledTime: true },
          },
        },
      },
    },
  });
  if (!row) throw new NotFoundError();
  return {
    id: row.id,
    reference: row.reference,
    customerId: row.customer.id,
    customerName: row.customer.name,
    startDate: row.startDate,
    endDate: row.endDate,
    state: stateOf(row),
    terms: row.terms,
    endedAt: row.endedAt,
    endReason: row.endReason,
    endedByName: nameOf(row.endedBy),
    // The chief who receives the monthly visits, and the project it follows.
    lead: leadOf(row),
    projectId: row.projectId,
    monthly: Boolean(row.leadId || row.projectId),
    createdAt: row.createdAt,
    createdByName: nameOf(row.createdBy),
    elevators: row.elevators.map(({ elevator }) => ({
      id: elevator.id,
      reference: elevator.reference,
      elevatorType: elevator.elevatorType,
      buildingName: elevator.building.name,
    })),
    inspections: row.requests.map((request) => {
      const visit = request.interventions[0];
      return {
        requestId: request.id,
        reference: request.reference,
        category: request.category as InspectionCategory,
        requestStatus: request.status,
        elevatorReference: request.elevator.reference,
        visitReference: visit?.reference ?? null,
        visitStatus: visit?.status ?? null,
        scheduledDate: visit?.scheduledDate ?? null,
        scheduledTime: timeOf(visit?.scheduledTime ?? null),
      };
    }),
  };
}

// The contracts that cover an elevator, the newest first (MRQ-03). Read by the
// request page and the elevator page; the caller has already been checked.
export async function contractsCovering(elevatorId: string) {
  const rows = await prisma.maintenanceContract.findMany({
    where: { elevators: { some: { elevatorId } } },
    orderBy: [{ startDate: "desc" }, { reference: "desc" }],
    select: { id: true, reference: true, startDate: true, endDate: true, endedAt: true },
  });
  return rows.map((row) => ({ id: row.id, reference: row.reference, startDate: row.startDate, endDate: row.endDate, state: stateOf(row) }));
}

export async function listElevatorContracts(ctx: AccessContext, elevatorId: string) {
  assertSees(ctx);
  if (!isUuid(elevatorId)) throw new NotFoundError();
  return contractsCovering(elevatorId);
}

// ── Planning an inspection ──

const inspectionSchema = z.object({
  contractId: id("Unknown contract."),
  elevatorId: id("Choose an elevator."),
  date: z.date({ error: "Choose the day of the inspection." }),
  time: z.string().optional(),
  category: z.enum(INSPECTION_CATEGORIES, { error: "Choose what is planned." }),
  instructions: z.string().trim().max(5000).optional(),
  priority: z.enum(INTERVENTION_PRIORITY_KEYS).default("normal"),
  assigneeId: id("Choose a person.").optional(),
});

export async function planInspection(ctx: AccessContext, rawInput: z.input<typeof inspectionSchema>) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.schedule")) {
    throw new ForbiddenError("You may not plan maintenance visits.");
  }
  const input = parseInput(inspectionSchema, rawInput);
  if (input.assigneeId && !can(ctx, "maintenance.assign")) throw new ForbiddenError("You may not assign maintenance visits.");
  const time = parsePreferredTime(input.time);

  return prisma.$transaction(async (tx) => {
    const contract = await tx.maintenanceContract.findUnique({
      where: { id: input.contractId },
      select: {
        id: true,
        reference: true,
        customerId: true,
        startDate: true,
        endDate: true,
        endedAt: true,
        elevators: { where: { elevatorId: input.elevatorId }, select: { elevator: { select: { buildingId: true } } } },
      },
    });
    if (!contract) throw new NotFoundError();
    const covered = contract.elevators[0];
    const check = checkInspection({ contract, covered: Boolean(covered), date: input.date, today: startOfToday() });
    if (!check.ok) throw refused(check);

    const reference = await nextReference(tx, "MR", { width: 4 });
    const description = input.instructions || `${REQUEST_CATEGORIES[input.category]} planned under contract ${contract.reference}.`;
    const request = await tx.maintenanceRequest.create({
      data: {
        reference,
        customerId: contract.customerId,
        buildingId: covered.elevator.buildingId,
        elevatorId: input.elevatorId,
        source: "contract",
        contractId: contract.id,
        submittedById: ctx.userId,
        category: input.category,
        description,
        // The day the company chose; it is also the appointment.
        preferredDate: input.date,
        preferredTime: timeValue(time),
        // Planned by the company itself: there is nothing to decide.
        status: "approved",
        events: { create: { eventType: "inspection_planned", actorId: ctx.userId, clientVisible: true } },
      },
      select: { id: true, reference: true },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_request.planned",
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { reference, contractId: contract.id, elevatorId: input.elevatorId, category: input.category },
    });
    const visit = await scheduleIn(tx, ctx, request, {
      date: input.date,
      time,
      instructions: input.instructions,
      priority: input.priority,
      assigneeId: input.assigneeId,
      announce: false,
    });
    // The customer's portal users learn of the visit; nobody asked for it.
    await notify(tx, {
      recipientIds: await clientRecipientsOf(tx, request.id),
      type: "maintenance_request.inspection_planned",
      title: `Inspection planned: ${reference}`,
      body: `${whenText(input.date, time)}.`,
      linkPath: `/portal/requests/${request.id}`,
    });
    return { requestId: request.id, requestReference: reference, visitId: visit.id, visitReference: visit.reference };
  });
}
