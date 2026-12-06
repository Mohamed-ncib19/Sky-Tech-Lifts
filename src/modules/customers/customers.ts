import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { writeAudit } from "@/server/audit";
import { isUuid, parseInput } from "@/server/validation";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const customerSchema = z.object({
  name: z.string().trim().min(1, "The customer name is required.").max(200),
  customerType: optionalText(50),
  phone: optionalText(50),
  email: optionalText(200),
  address: optionalText(300),
  city: optionalText(100),
  notes: optionalText(2000),
});

const buildingFields = {
  name: z.string().trim().min(1, "The building name is required.").max(200),
  buildingType: optionalText(50),
  address: optionalText(300),
  city: optionalText(100),
  contactName: optionalText(200),
  contactPhone: optionalText(50),
};
const buildingSchema = z.object({ customerId: z.string().refine(isUuid, "Choose a customer."), ...buildingFields });

// Shapes other modules use when a customer or building is created as part of
// their own operation (a project that brings its customer with it).
export const newCustomerSchema = customerSchema;
export const newBuildingSchema = z.object(buildingFields);

export type CustomerInput = z.input<typeof customerSchema>;
export type BuildingInput = z.input<typeof buildingSchema>;

function assertManagesCustomers(ctx: AccessContext) {
  if (!can(ctx, "customer.manage")) throw new ForbiddenError();
}

// The "In" variants run inside a transaction the caller already holds, so a
// customer, its building and whatever needs them are saved together or not at all.
export async function createCustomerIn(tx: Tx, ctx: AccessContext, data: z.output<typeof customerSchema>) {
  assertManagesCustomers(ctx);
  const customer = await tx.customer.create({ data: { ...data, createdById: ctx.userId } });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "customer.created",
    entityType: "customer",
    entityId: customer.id,
    changes: { name: customer.name },
  });
  return customer;
}

export async function createBuildingIn(
  tx: Tx,
  ctx: AccessContext,
  customerId: string,
  data: z.output<typeof newBuildingSchema>,
) {
  assertManagesCustomers(ctx);
  const customer = await tx.customer.findFirst({ where: { id: customerId, archivedAt: null } });
  if (!customer) throw new NotFoundError();
  const building = await tx.building.create({ data: { ...data, customerId } });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "building.created",
    entityType: "building",
    entityId: building.id,
    changes: { name: building.name, customerId },
  });
  return building;
}

// A customer that is still in use, for a module that links its own records to it.
export function findCustomerIn(tx: Tx, customerId: string) {
  return tx.customer.findFirst({ where: { id: customerId, archivedAt: null }, select: { id: true, name: true } });
}

// A building that is still in use, for a module that links its own records to it.
export function findBuildingIn(tx: Tx, buildingId: string) {
  return tx.building.findFirst({ where: { id: buildingId, archivedAt: null }, select: { id: true, customerId: true } });
}

export async function createCustomer(ctx: AccessContext, input: CustomerInput) {
  assertManagesCustomers(ctx);
  const data = parseInput(customerSchema, input);
  return prisma.$transaction((tx) => createCustomerIn(tx, ctx, data));
}

export async function createBuilding(ctx: AccessContext, input: BuildingInput) {
  assertManagesCustomers(ctx);
  const { customerId, ...data } = parseInput(buildingSchema, input);
  return prisma.$transaction((tx) => createBuildingIn(tx, ctx, customerId, data));
}

export async function listCustomers(ctx: AccessContext) {
  assertManagesCustomers(ctx);
  const rows = await prisma.customer.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    include: { _count: { select: { buildings: true, projects: true } } },
  });
  return rows.map(({ _count, ...customer }) => ({
    ...customer,
    buildingCount: _count.buildings,
    projectCount: _count.projects,
  }));
}

export async function getCustomer(ctx: AccessContext, customerId: string) {
  assertManagesCustomers(ctx);
  if (!isUuid(customerId)) throw new NotFoundError();
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, archivedAt: null },
    include: {
      buildings: { where: { archivedAt: null }, orderBy: { name: "asc" } },
      projects: {
        where: { archivedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, reference: true, name: true, status: true },
      },
    },
  });
  if (!customer) throw new NotFoundError();
  return customer;
}

// ───────────── Client portal (CLP-04, CLP-05) ─────────────

// The buildings a client user may see: those of their own customer, all of
// them or only the ones chosen for that person. The filter is part of the
// query. Anyone who is not a client of a customer gets nothing.
export function clientBuildingScope(ctx: AccessContext): Prisma.BuildingWhereInput {
  if (ctx.userType !== "client" || !ctx.customerId || !can(ctx, "portal.access")) {
    throw new ForbiddenError("The client portal is for client accounts.");
  }
  return {
    customerId: ctx.customerId,
    archivedAt: null,
    ...(ctx.buildingIds === "all" ? {} : { id: { in: ctx.buildingIds ?? [] } }),
  };
}

// One elevator of the caller's own buildings, with what a client may read of
// it. Another customer's elevator and a missing one look the same.
export async function getPortalElevator(ctx: AccessContext, elevatorId: string) {
  const scope = clientBuildingScope(ctx);
  if (!isUuid(elevatorId)) throw new NotFoundError();
  const building = await prisma.building.findFirst({
    where: { ...scope, elevators: { some: { id: elevatorId } } },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      elevators: {
        where: { id: elevatorId },
        select: {
          id: true,
          reference: true,
          elevatorType: true,
          manufacturer: true,
          model: true,
          capacityKg: true,
          capacityPassengers: true,
          floorsServed: true,
          installationDate: true,
          warrantyEnd: true,
          status: true,
        },
      },
    },
  });
  const elevator = building?.elevators[0];
  if (!building || !elevator) throw new NotFoundError();
  return {
    ...elevator,
    buildingId: building.id,
    buildingName: building.name,
    buildingAddress: [building.address, building.city].filter(Boolean).join(", ") || null,
  };
}

// The caller's buildings with their elevators, by name.
export async function listPortalBuildings(ctx: AccessContext) {
  const buildings = await prisma.building.findMany({
    where: clientBuildingScope(ctx),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      elevators: {
        orderBy: { reference: "asc" },
        select: { id: true, reference: true, elevatorType: true, manufacturer: true, model: true, status: true },
      },
    },
  });
  return buildings;
}

// The caller's own company, as the portal shows it.
export async function getPortalCustomer(ctx: AccessContext) {
  clientBuildingScope(ctx);
  return prisma.customer.findUniqueOrThrow({
    where: { id: ctx.customerId },
    select: { id: true, name: true, phone: true, email: true, address: true, city: true },
  });
}

// An elevator the caller may see, with its building; null otherwise.
export function findPortalElevator(db: Tx | typeof prisma, ctx: AccessContext, elevatorId: string) {
  return db.building.findFirst({
    where: { ...clientBuildingScope(ctx), elevators: { some: { id: elevatorId } } },
    select: { id: true, name: true, customerId: true, elevators: { where: { id: elevatorId }, select: { id: true, reference: true } } },
  });
}

// The elevators that stand in the buildings of one customer, by building then
// reference. For other modules that attach something to a customer's elevators
// (a maintenance contract); the caller has already been checked.
export async function listElevatorsOfCustomerIn(db: Tx | typeof prisma, customerId: string) {
  const buildings = await db.building.findMany({
    where: { customerId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, elevators: { orderBy: { reference: "asc" }, select: { id: true, reference: true, elevatorType: true } } },
  });
  return buildings.flatMap((building) =>
    building.elevators.map((elevator) => ({ ...elevator, buildingId: building.id, buildingName: building.name })),
  );
}

// Customers with their buildings, for the "new project" form.
export async function listCustomerBuildings(ctx: AccessContext) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  return prisma.customer.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      buildings: { where: { archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } },
    },
  });
}
