import { z } from "zod";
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
