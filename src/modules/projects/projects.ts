import { ELEVATOR_TYPES } from "@/domain/elevator-types";
import { PROJECT_STATUS_KEYS } from "@/domain/project";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { writeAudit } from "@/server/audit";
import {
  createBuildingIn,
  createCustomerIn,
  findBuildingIn,
  newBuildingSchema,
  newCustomerSchema,
} from "@/modules/customers";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { appointChiefIn, listTeam, mayAssign } from "./assignments";
import { projectScope } from "./scope";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

// An amount of money as text (no binary floating point): up to 3 decimals.
const AMOUNT = /^\d{1,11}(\.\d{1,3})?$/;
const unitPrice = z.string().trim().regex(AMOUNT, "The price of an elevator must be a positive amount with at most 3 decimals.");

// An elevator's type: one of the known kinds (src/domain/elevator-types.ts).
const elevatorType = z.enum(ELEVATOR_TYPES, { error: "Choose the type of the elevator from the list." });

// The elevators named when the project is created: a type each, the serial
// number when it is already known. No serial number twice in one project.
const plannedElevators = z
  .array(
    z.object({
      elevatorType,
      serialNumber: optionalText(100),
      manufacturer: optionalText(100),
      model: optionalText(100),
      unitPrice: unitPrice.optional(),
    }),
  )
  .max(50, "A project has at most 50 elevators.")
  .refine(
    (rows) => {
      const serials = rows.map((row) => row.serialNumber?.toLowerCase()).filter(Boolean);
      return new Set(serials).size === serials.length;
    },
    { message: "The same serial number is given to two elevators." },
  );

const projectSchema = z
  .object({
    name: z.string().trim().min(1, "The project name is required.").max(200),
    description: optionalText(4000),
    // The customer and the building are either picked or created with the project.
    customerId: z.string().refine(isUuid, "Choose a customer.").optional(),
    newCustomer: newCustomerSchema.optional(),
    buildingId: z.string().refine(isUuid, "Choose a building.").optional(),
    newBuilding: newBuildingSchema.optional(),
    // Planned elevators to create with the project; details are filled in later.
    elevatorCount: z.number({ error: "The number of elevators must be a whole number." }).int().min(0).max(50).optional(),
    // Or the elevators themselves, with their type (the new-project form).
    elevators: plannedElevators.optional(),
    // The montage project chief who leads it from the start (the new-project
    // form requires one; the step task of each step goes to them).
    chiefId: z.string().refine(isUuid, "Choose the project chief.").optional(),
    startDate: z.date().optional(),
    expectedEndDate: z.date().optional(),
    // Kept as text so no binary floating point touches money.
    contractValue: z
      .string()
      .trim()
      .regex(/^\d{1,11}(\.\d{1,3})?$/, "The contract value must be a positive amount with at most 3 decimals.")
      .optional(),
  })
  .refine((p) => Boolean(p.customerId) !== Boolean(p.newCustomer), { message: "Choose a customer or add a new one." })
  .refine((p) => !(p.elevators && p.elevatorCount), { message: "Give the elevators or their number, not both." })
  .refine((p) => Boolean(p.buildingId) !== Boolean(p.newBuilding) && !(p.newCustomer && p.buildingId), {
    message: "Choose a building or add a new one.",
  })
  .refine((p) => !p.startDate || !p.expectedEndDate || p.expectedEndDate >= p.startDate, {
    message: "The expected completion date cannot be before the start date.",
  });

const positiveInt = (label: string, max: number) =>
  z.number({ error: `${label} must be a whole number.` }).int().min(1).max(max).optional();

const elevatorSchema = z.object({
  projectId: z.string().refine(isUuid, "Unknown project."),
  elevatorType: elevatorType.optional(),
  manufacturer: optionalText(100),
  model: optionalText(100),
  serialNumber: optionalText(100),
  unitPrice: unitPrice.optional(),
  capacityKg: positiveInt("The capacity in kg", 100_000),
  capacityPassengers: positiveInt("The passenger capacity", 500),
  floorsServed: positiveInt("The number of floors", 300),
});

export type ProjectInput = z.input<typeof projectSchema>;
export type ElevatorInput = z.input<typeof elevatorSchema>;


function seesContractValue(ctx: AccessContext) {
  return can(ctx, "project.create") || can(ctx, "finance.view");
}

const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));
const OPEN_STATUSES = ["draft", "active", "on_hold", "pending_final_approval"];

// Open projects whose expected completion date has passed.
export const delayedProjectFilter = (): Prisma.ProjectWhereInput => ({
  status: { in: OPEN_STATUSES },
  expectedEndDate: { lt: startOfToday() },
});

export async function createProject(ctx: AccessContext, input: ProjectInput) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const { customerId, newCustomer, buildingId, newBuilding, elevatorCount, elevators, chiefId, ...data } = parseInput(projectSchema, input);
  return prisma.$transaction(async (tx) => {
    const customer = newCustomer ? await createCustomerIn(tx, ctx, newCustomer) : { id: customerId! };
    const building = newBuilding
      ? await createBuildingIn(tx, ctx, customer.id, newBuilding)
      : await findBuildingIn(tx, buildingId!);
    if (!building || building.customerId !== customer.id) {
      throw new ValidationError("building_not_of_customer", "This building does not belong to the chosen customer.");
    }
    const stage = await tx.projectStage.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
    if (!stage) throw new ValidationError("no_project_stage", "No project stage is configured.");

    const project = await tx.project.create({
      data: {
        ...data,
        customerId: customer.id,
        buildingId: building.id,
        reference: await nextReference(tx, "PRJ", { width: 4 }),
        stageId: stage.id,
        status: "active",
        createdById: ctx.userId,
      },
    });
    // The first line of the project's stage history.
    await tx.projectStageHistory.create({ data: { projectId: project.id, toStageId: stage.id, actorId: ctx.userId } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.created",
      entityType: "project",
      entityId: project.id,
      projectId: project.id,
      changes: { reference: project.reference, name: project.name, customerId: project.customerId },
    });
    for (let i = 0; i < (elevatorCount ?? 0); i += 1) await insertElevator(tx, ctx, project, {});
    for (const elevator of elevators ?? []) await insertElevator(tx, ctx, project, elevator);
    // After the elevators, so the chief's notice lists them.
    if (chiefId) await appointChiefIn(tx, ctx, project, chiefId);
    return project;
  });
}

const optionalId = z.string().refine(isUuid, "Unknown filter value.").optional();
const listFilterSchema = z.object({
  // Words looked for in the name, the reference and the customer's name.
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
  status: z.enum(PROJECT_STATUS_KEYS).optional(),
  customerId: optionalId,
  // A person who manages or leads the project now.
  personId: optionalId,
  // The stage it stands in, only the open ones, only the late ones (from the dashboard).
  stageId: optionalId,
  open: z.boolean().optional(),
  delayed: z.boolean().optional(),
});
export type ProjectListFilter = z.input<typeof listFilterSchema>;

const LEADS = ["manager", "chief"];

// The projects the caller may see, newest first, narrowed by the filter. The
// filter is added to the caller's scope, never in place of it.
export async function listProjects(ctx: AccessContext, rawFilter: ProjectListFilter = {}) {
  const filter = parseInput(listFilterSchema, rawFilter);
  // "%", "_" and "\" mean something in a database pattern: here they are plain text.
  const words = filter.q ? ({ contains: filter.q.replace(/[\\%_]/g, (char) => `\\${char}`), mode: "insensitive" } as const) : undefined;
  const rows = await prisma.project.findMany({
    where: {
      AND: [
        projectScope(ctx),
        words ? { OR: [{ name: words }, { reference: words }, { customer: { name: words } }] } : {},
        filter.personId ? { assignments: { some: { userId: filter.personId, endedAt: null, assignmentRole: { in: LEADS } } } } : {},
        filter.delayed ? delayedProjectFilter() : {},
        filter.open ? { status: { in: OPEN_STATUSES as (typeof PROJECT_STATUS_KEYS)[number][] } } : {},
      ],
      status: filter.status,
      customerId: filter.customerId,
      stageId: filter.stageId,
    },
    orderBy: [{ createdAt: "desc" }, { reference: "desc" }],
    include: {
      customer: { select: { name: true } },
      building: { select: { name: true } },
      stage: { select: { id: true, label: true } },
      assignments: {
        where: { assignmentRole: "chief", endedAt: null },
        take: 1,
        select: { user: { select: { employeeProfile: { select: { fullName: true } } } } },
      },
      _count: { select: { elevators: true } },
    },
  });
  const today = startOfToday();
  return rows.map((p) => ({
    chiefName: p.assignments[0]?.user.employeeProfile?.fullName ?? null,
    id: p.id,
    reference: p.reference,
    name: p.name,
    status: p.status,
    stageId: p.stage.id,
    stageLabel: p.stage.label,
    customerName: p.customer.name,
    buildingName: p.building.name,
    expectedEndDate: p.expectedEndDate,
    elevatorCount: p._count.elevators,
    delayed: OPEN_STATUSES.includes(p.status) && p.expectedEndDate !== null && p.expectedEndDate < today,
  }));
}

// What the list can be narrowed by: the customers of the caller's projects and
// the people who manage or lead them now.
export async function listProjectFilterOptions(ctx: AccessContext) {
  const [customers, people] = await Promise.all([
    prisma.project.findMany({ where: projectScope(ctx), distinct: ["customerId"], select: { customer: { select: { id: true, name: true } } } }),
    prisma.projectAssignment.findMany({
      where: { endedAt: null, assignmentRole: { in: LEADS }, project: projectScope(ctx) },
      distinct: ["userId"],
      select: { userId: true, user: { select: { employeeProfile: { select: { fullName: true } } } } },
    }),
  ]);
  const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
  return {
    customers: customers.map((row) => row.customer).sort(byName),
    people: people.map((row) => ({ id: row.userId, name: row.user.employeeProfile?.fullName ?? "Unknown" })).sort(byName),
  };
}

export async function getProject(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const p = await prisma.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true } },
      building: { select: { id: true, name: true, address: true, city: true } },
      stage: { select: { id: true, key: true, label: true } },
      elevators: { orderBy: { reference: "asc" } },
    },
  });
  if (!p) throw new NotFoundError();
  const [stageList, reached, team, canAssign] = await Promise.all([
    prisma.projectStage.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, key: true, label: true, description: true },
    }),
    // The last time the project entered each stage, for the dates of its steps.
    prisma.projectStageHistory.groupBy({ by: ["toStageId"], where: { projectId: p.id }, _max: { createdAt: true } }),
    listTeam(p.id),
    mayAssign(prisma, ctx, p.id),
  ]);
  const reachedAt = new Map(reached.map((row) => [row.toStageId, row._max.createdAt]));
  const stages = stageList.map((stage) => ({ ...stage, reachedAt: reachedAt.get(stage.id) ?? null }));
  return {
    ...team,
    canAssign,
    id: p.id,
    stages,
    reference: p.reference,
    name: p.name,
    description: p.description,
    status: p.status,
    stage: p.stage,
    customer: p.customer,
    building: p.building,
    startDate: p.startDate,
    expectedEndDate: p.expectedEndDate,
    delayed: OPEN_STATUSES.includes(p.status) && p.expectedEndDate !== null && p.expectedEndDate < startOfToday(),
    // Money leaves the service only for callers allowed to see it.
    contractValue: seesContractValue(ctx) && p.contractValue !== null ? p.contractValue.toString() : null,
    currency: p.currency,
    createdAt: p.createdAt,
    canEdit: can(ctx, "project.create"),
    canMoveStage: can(ctx, "project.create"),
    elevators: p.elevators.map((e) => ({
      id: e.id,
      reference: e.reference,
      elevatorType: e.elevatorType,
      manufacturer: e.manufacturer,
      model: e.model,
      serialNumber: e.serialNumber,
      // Money: only for callers allowed to see it, like the contract value.
      unitPrice: seesContractValue(ctx) && e.unitPrice !== null ? e.unitPrice.toFixed(3) : null,
      capacityKg: e.capacityKg,
      capacityPassengers: e.capacityPassengers,
      floorsServed: e.floorsServed,
      status: e.status,
    })),
  };
}

export async function addElevator(ctx: AccessContext, input: ElevatorInput) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const { projectId, ...data } = parseInput(elevatorSchema, input);
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findFirst({ where: { ...projectScope(ctx), id: projectId } });
    if (!project) throw new NotFoundError();
    return insertElevator(tx, ctx, project, data);
  });
}

async function insertElevator(
  tx: Tx,
  ctx: AccessContext,
  project: { id: string; buildingId: string },
  data: Partial<Omit<z.output<typeof elevatorSchema>, "projectId">>,
) {
  const elevator = await tx.elevator.create({
    data: {
      ...data,
      reference: await nextReference(tx, "ELV", { width: 4 }),
      projectId: project.id,
      buildingId: project.buildingId,
      status: "planned",
    },
  });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "elevator.created",
    entityType: "elevator",
    entityId: elevator.id,
    projectId: project.id,
    changes: { reference: elevator.reference, projectId: project.id, type: elevator.elevatorType, serialNumber: elevator.serialNumber },
  });
  return elevator;
}

const figureRow = {
  id: true,
  reference: true,
  name: true,
  status: true,
  expectedEndDate: true,
  customer: { select: { name: true } },
} as const;

// Counts and short lists for the dashboard, or null when the caller does not
// see all projects. Every number is counted from the database.
// The profile of one elevator (ELV-01): for people who see every project or
// all maintenance, and for people working on the elevator's project.
export const ELEVATOR_STATUSES = [
  "planned",
  "in_procurement",
  "manufacturing",
  "ready_for_delivery",
  "installation_in_progress",
  "operational",
  "under_maintenance",
  "out_of_service",
] as const;

// ───────────── Every elevator, across projects (P2-020) ─────────────

// Which elevators an employee may see: all of them for people who follow every
// project or all maintenance, otherwise those of their own projects.
function elevatorScope(ctx: AccessContext): Prisma.ElevatorWhereInput {
  if (ctx.userType !== "internal") throw new ForbiddenError();
  const seesAll = can(ctx, "project.view_all") || can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review");
  return seesAll ? {} : { project: projectScope(ctx) };
}

const MAX_ELEVATOR_ROWS = 200;
const elevatorFilterSchema = z.object({
  status: z.enum(ELEVATOR_STATUSES).optional(),
  buildingId: z.string().refine(isUuid, "Unknown filter value.").optional(),
  // One type of elevator (from the dashboard's fleet by type).
  elevatorType: z.enum(ELEVATOR_TYPES).optional(),
});
export type ElevatorListFilter = z.input<typeof elevatorFilterSchema>;

export async function listElevators(ctx: AccessContext, rawFilter: ElevatorListFilter = {}) {
  const scope = elevatorScope(ctx);
  const filter = parseInput(elevatorFilterSchema, rawFilter);
  const rows = await prisma.elevator.findMany({
    where: { AND: [scope], status: filter.status, buildingId: filter.buildingId, elevatorType: filter.elevatorType },
    orderBy: { reference: "asc" },
    take: MAX_ELEVATOR_ROWS,
    select: {
      id: true,
      reference: true,
      elevatorType: true,
      serialNumber: true,
      status: true,
      building: { select: { id: true, name: true, customer: { select: { name: true } } } },
      project: { select: { id: true, name: true } },
    },
  });
  return rows.map(({ building, project, ...elevator }) => ({
    ...elevator,
    buildingId: building.id,
    buildingName: building.name,
    customerName: building.customer.name,
    projectId: project?.id ?? null,
    projectName: project?.name ?? null,
  }));
}

// The whole fleet the caller may see, counted in the database (the list
// stops at 200 rows): by status, by type, and the customers with the most
// elevators.
export async function getFleetFigures(ctx: AccessContext) {
  const scope = elevatorScope(ctx);
  const [byStatus, byType, byBuilding] = await Promise.all([
    prisma.elevator.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    prisma.elevator.groupBy({ by: ["elevatorType"], where: scope, _count: { _all: true } }),
    prisma.elevator.groupBy({ by: ["buildingId"], where: scope, _count: { _all: true } }),
  ]);
  // One elevator per building, to name the building's customer.
  const buildings = await prisma.elevator.findMany({
    where: { AND: [scope, { buildingId: { in: byBuilding.map((row) => row.buildingId) } }] },
    distinct: ["buildingId"],
    select: { buildingId: true, building: { select: { customer: { select: { id: true, name: true } } } } },
  });
  const customerOf = new Map(buildings.map((row) => [row.buildingId, row.building.customer]));
  const perCustomer = new Map<string, { id: string; name: string; count: number }>();
  for (const row of byBuilding) {
    const customer = customerOf.get(row.buildingId);
    if (!customer) continue;
    const entry = perCustomer.get(customer.id) ?? { ...customer, count: 0 };
    entry.count += row._count._all;
    perCustomer.set(customer.id, entry);
  }
  return {
    total: byStatus.reduce((sum, row) => sum + row._count._all, 0),
    byStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])) as Record<string, number>,
    byType: byType.map((row) => ({ type: row.elevatorType, count: row._count._all })).sort((a, b) => b.count - a.count),
    byCustomer: [...perCustomer.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

// The buildings that have an elevator the caller may see, named with their customer.
export async function listElevatorFilterOptions(ctx: AccessContext) {
  const rows = await prisma.elevator.findMany({
    where: elevatorScope(ctx),
    distinct: ["buildingId"],
    select: { building: { select: { id: true, name: true, customer: { select: { name: true } } } } },
  });
  return {
    buildings: rows
      .map((row) => ({ id: row.building.id, name: `${row.building.customer.name}, ${row.building.name}` }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function getElevator(ctx: AccessContext, elevatorId: string) {
  if (!isUuid(elevatorId) || ctx.userType !== "internal") throw new NotFoundError();
  const seesAll = can(ctx, "project.view_all") || can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review");
  const row = await prisma.elevator.findFirst({
    where: { id: elevatorId, ...(seesAll ? {} : { project: projectScope(ctx) }) },
    select: {
      id: true,
      reference: true,
      serialNumber: true,
      elevatorType: true,
      manufacturer: true,
      model: true,
      unitPrice: true,
      capacityKg: true,
      capacityPassengers: true,
      floorsServed: true,
      speedMps: true,
      specifications: true,
      installationDate: true,
      warrantyStart: true,
      warrantyEnd: true,
      status: true,
      building: { select: { id: true, name: true, address: true, city: true, customer: { select: { id: true, name: true } } } },
      project: { select: { id: true, name: true, reference: true } },
    },
  });
  if (!row) throw new NotFoundError();
  const { building, project, speedMps, specifications, unitPrice: price, ...elevator } = row;
  return {
    ...elevator,
    unitPrice: seesContractValue(ctx) && price !== null ? price.toFixed(3) : null,
    speedMps: speedMps?.toString() ?? null,
    specifications: Object.entries((specifications ?? {}) as Record<string, unknown>).map(([name, value]) => ({ name, value: String(value) })),
    buildingName: building.name,
    buildingAddress: [building.address, building.city].filter(Boolean).join(", ") || null,
    customerId: building.customer.id,
    customerName: building.customer.name,
    projectId: project?.id ?? null,
    projectName: project?.name ?? null,
    projectReference: project?.reference ?? null,
  };
}

export async function getProjectFigures(ctx: AccessContext) {
  if (!can(ctx, "project.view_all")) return null;
  const visible = { archivedAt: null };
  const [active, delayed, completed, total, installing, recentProjects, delayedProjects] = await Promise.all([
    prisma.project.count({ where: { ...visible, status: { in: ["active", "pending_final_approval"] } } }),
    prisma.project.count({ where: { ...visible, ...delayedProjectFilter() } }),
    prisma.project.count({ where: { ...visible, status: "completed" } }),
    prisma.elevator.count(),
    prisma.elevator.count({ where: { status: "installation_in_progress" } }),
    prisma.project.findMany({
      where: visible,
      orderBy: [{ createdAt: "desc" }, { reference: "desc" }],
      take: 5,
      select: figureRow,
    }),
    prisma.project.findMany({
      where: { ...visible, ...delayedProjectFilter() },
      orderBy: { expectedEndDate: "asc" },
      take: 5,
      select: figureRow,
    }),
  ]);
  return {
    projects: { active, delayed, completed },
    elevators: { total, installing },
    recentProjects,
    delayedProjects,
  };
}

// Projects waiting for a decision the caller is allowed to take (dashboard,
// "needs you"): open projects nobody leads, and open projects past their
// expected completion date. For holders of `project.assign` every project;
// for holders of `project.assign_own` the projects they manage.
export async function listProjectsNeedingAttention(ctx: AccessContext) {
  const scope: Prisma.ProjectWhereInput | null = can(ctx, "project.assign")
    ? projectScope(ctx)
    : can(ctx, "project.assign_own")
      ? { ...projectScope(ctx), assignments: { some: { userId: ctx.userId, assignmentRole: "manager", endedAt: null } } }
      : null;
  if (!scope) return { withoutChief: [], late: [] };
  const row = { id: true, name: true, reference: true, expectedEndDate: true, customer: { select: { name: true } } } as const;
  const [withoutChief, late] = await Promise.all([
    prisma.project.findMany({
      where: {
        AND: [scope, { status: { in: ["draft", "active", "on_hold"] } }, { assignments: { none: { assignmentRole: "chief", endedAt: null } } }],
      },
      orderBy: [{ expectedEndDate: { sort: "asc", nulls: "last" } }, { reference: "asc" }],
      select: row,
    }),
    prisma.project.findMany({
      where: { AND: [scope, delayedProjectFilter()] },
      orderBy: [{ expectedEndDate: "asc" }, { reference: "asc" }],
      select: row,
    }),
  ]);
  const toItem = (p: (typeof late)[number]) => ({
    id: p.id,
    name: p.name,
    reference: p.reference,
    customerName: p.customer.name,
    expectedEndDate: p.expectedEndDate,
  });
  return { withoutChief: withoutChief.map(toItem), late: late.map(toItem) };
}

// ───────────── Elevator status ─────────────


const elevatorStatusSchema = z.object({
  elevatorId: z.string().refine(isUuid, "Unknown elevator."),
  status: z.enum(ELEVATOR_STATUSES, { error: "Choose a status." }),
});

// Where an elevator of a project stands, from planning to service. Approving the
// final completion moves the ones being installed to "operational" by itself.
export async function setElevatorStatus(ctx: AccessContext, input: z.input<typeof elevatorStatusSchema>) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  const data = parseInput(elevatorStatusSchema, input);
  return prisma.$transaction(async (tx) => {
    const elevator = await tx.elevator.findFirst({
      where: { id: data.elevatorId, project: projectScope(ctx) },
      select: { id: true, status: true, reference: true, projectId: true },
    });
    if (!elevator) throw new NotFoundError();
    if (elevator.status === data.status) return elevator;
    await tx.elevator.update({ where: { id: elevator.id }, data: { status: data.status } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "elevator.status_changed",
      entityType: "elevator",
      entityId: elevator.id,
      projectId: elevator.projectId ?? undefined,
      changes: { reference: elevator.reference, from: elevator.status, to: data.status },
    });
    return { ...elevator, status: data.status };
  });
}

// What an invoice of a project starts from (finance): for each project that
// is not archived, its customer and its elevators with their type, serial
// number and price before tax. Money, so only for people who see finance.
export async function listProjectBilling(ctx: AccessContext) {
  if (!can(ctx, "finance.view")) throw new ForbiddenError();
  const rows = await prisma.project.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    take: 500,
    select: {
      id: true,
      reference: true,
      name: true,
      customerId: true,
      currency: true,
      elevators: {
        orderBy: { reference: "asc" },
        select: { reference: true, elevatorType: true, serialNumber: true, manufacturer: true, model: true, unitPrice: true },
      },
    },
  });
  return rows.map((project) => ({
    ...project,
    elevators: project.elevators.map((elevator) => ({ ...elevator, unitPrice: elevator.unitPrice?.toFixed(3) ?? null })),
  }));
}
