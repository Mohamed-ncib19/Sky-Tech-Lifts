import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { writeAudit } from "./audit";
import { nextReference } from "./references";
import { isUuid, parseInput } from "./validation";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const projectSchema = z
  .object({
    name: z.string().trim().min(1, "The project name is required.").max(200),
    description: optionalText(4000),
    customerId: z.string().refine(isUuid, "Choose a customer."),
    buildingId: z.string().refine(isUuid, "Choose a building."),
    startDate: z.date().optional(),
    expectedEndDate: z.date().optional(),
    // Kept as text so no binary floating point touches money.
    contractValue: z
      .string()
      .trim()
      .regex(/^\d{1,11}(\.\d{1,3})?$/, "The contract value must be a positive amount with at most 3 decimals.")
      .optional(),
  })
  .refine((p) => !p.startDate || !p.expectedEndDate || p.expectedEndDate >= p.startDate, {
    message: "The expected completion date cannot be before the start date.",
  });

const positiveInt = (label: string, max: number) =>
  z.number({ error: `${label} must be a whole number.` }).int().min(1).max(max).optional();

const elevatorSchema = z.object({
  projectId: z.string().refine(isUuid, "Unknown project."),
  elevatorType: optionalText(100),
  manufacturer: optionalText(100),
  model: optionalText(100),
  serialNumber: optionalText(100),
  capacityKg: positiveInt("The capacity in kg", 100_000),
  capacityPassengers: positiveInt("The passenger capacity", 500),
  floorsServed: positiveInt("The number of floors", 300),
});

export type ProjectInput = z.input<typeof projectSchema>;
export type ElevatorInput = z.input<typeof elevatorSchema>;

// Which projects the caller may see. Project assignments (chiefs, technicians)
// extend this scope when they are introduced.
function projectScope(ctx: AccessContext): Prisma.ProjectWhereInput {
  const visible: Prisma.ProjectWhereInput = { archivedAt: null };
  return can(ctx, "project.view_all") ? visible : { ...visible, managerId: ctx.userId };
}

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
  const data = parseInput(projectSchema, input);
  return prisma.$transaction(async (tx) => {
    const building = await tx.building.findFirst({ where: { id: data.buildingId, archivedAt: null } });
    if (!building || building.customerId !== data.customerId) {
      throw new ValidationError("building_not_of_customer", "This building does not belong to the chosen customer.");
    }
    const stage = await tx.projectStage.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
    if (!stage) throw new ValidationError("no_project_stage", "No project stage is configured.");

    const project = await tx.project.create({
      data: {
        ...data,
        reference: await nextReference(tx, "PRJ", { width: 4 }),
        stageId: stage.id,
        status: "active",
        createdById: ctx.userId,
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "project.created",
      entityType: "project",
      entityId: project.id,
      changes: { reference: project.reference, name: project.name, customerId: project.customerId },
    });
    return project;
  });
}

export async function listProjects(ctx: AccessContext) {
  const rows = await prisma.project.findMany({
    where: projectScope(ctx),
    orderBy: [{ createdAt: "desc" }, { reference: "desc" }],
    include: {
      customer: { select: { name: true } },
      building: { select: { name: true } },
      stage: { select: { label: true } },
      _count: { select: { elevators: true } },
    },
  });
  const today = startOfToday();
  return rows.map((p) => ({
    id: p.id,
    reference: p.reference,
    name: p.name,
    status: p.status,
    stageLabel: p.stage.label,
    customerName: p.customer.name,
    buildingName: p.building.name,
    expectedEndDate: p.expectedEndDate,
    elevatorCount: p._count.elevators,
    delayed: OPEN_STATUSES.includes(p.status) && p.expectedEndDate !== null && p.expectedEndDate < today,
  }));
}

export async function getProject(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  const p = await prisma.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true } },
      building: { select: { id: true, name: true, address: true, city: true } },
      stage: { select: { key: true, label: true } },
      elevators: { orderBy: { reference: "asc" } },
    },
  });
  if (!p) throw new NotFoundError();
  return {
    id: p.id,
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
    elevators: p.elevators.map((e) => ({
      id: e.id,
      reference: e.reference,
      elevatorType: e.elevatorType,
      manufacturer: e.manufacturer,
      model: e.model,
      serialNumber: e.serialNumber,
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
      changes: { reference: elevator.reference, projectId: project.id },
    });
    return elevator;
  });
}
