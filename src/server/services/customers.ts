import { z } from "zod";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { writeAudit } from "./audit";
import { isUuid, parseInput } from "./validation";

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

const buildingSchema = z.object({
  customerId: z.string().refine(isUuid, "Choose a customer."),
  name: z.string().trim().min(1, "The building name is required.").max(200),
  buildingType: optionalText(50),
  address: optionalText(300),
  city: optionalText(100),
  contactName: optionalText(200),
  contactPhone: optionalText(50),
});

export type CustomerInput = z.input<typeof customerSchema>;
export type BuildingInput = z.input<typeof buildingSchema>;

function assertManagesCustomers(ctx: AccessContext) {
  if (!can(ctx, "customer.manage")) throw new ForbiddenError();
}

export async function createCustomer(ctx: AccessContext, input: CustomerInput) {
  assertManagesCustomers(ctx);
  const data = parseInput(customerSchema, input);
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({ data: { ...data, createdById: ctx.userId } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "customer.created",
      entityType: "customer",
      entityId: customer.id,
      changes: { name: customer.name },
    });
    return customer;
  });
}

export async function createBuilding(ctx: AccessContext, input: BuildingInput) {
  assertManagesCustomers(ctx);
  const data = parseInput(buildingSchema, input);
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({ where: { id: data.customerId, archivedAt: null } });
    if (!customer) throw new NotFoundError();
    const building = await tx.building.create({ data });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "building.created",
      entityType: "building",
      entityId: building.id,
      changes: { name: building.name, customerId: customer.id },
    });
    return building;
  });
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
