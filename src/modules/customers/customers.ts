import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/server/db";
import { checkCustomerArchive, FINISHED_PROJECT_STATUSES, OPEN_REQUEST_STATUSES } from "@/domain/customer";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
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
  // The matricule fiscal, printed on quotes, invoices and statements.
  taxId: optionalText(50),
  notes: optionalText(2000),
});

const contactFields = {
  fullName: z.string().trim().min(1, "The name of the contact is required.").max(200),
  position: optionalText(100),
  phone: optionalText(50),
  email: optionalText(200),
  // Absent: stays as it is. True: this person becomes the main contact.
  isPrimary: z.boolean().optional(),
};
const contactSchema = z.object(contactFields);
const newContactSchema = z.object({ customerId: z.string(), ...contactFields });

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
export type ContactInput = z.input<typeof contactSchema>;
export type NewContactInput = z.input<typeof newContactSchema>;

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
      contacts: {
        where: { removedAt: null },
        orderBy: [{ isPrimary: "desc" }, { fullName: "asc" }],
        select: { id: true, fullName: true, position: true, phone: true, email: true, isPrimary: true },
      },
    },
  });
  if (!customer) throw new NotFoundError();
  return customer;
}

// ───────────── Editing and archiving (CUS-01) ─────────────

const CUSTOMER_FIELDS = ["name", "customerType", "phone", "email", "address", "city", "taxId", "notes"] as const;

// Replaces the details of a customer with what the form holds: a field left
// empty is emptied. Only what changed is recorded.
export async function updateCustomer(ctx: AccessContext, customerId: string, input: CustomerInput) {
  assertManagesCustomers(ctx);
  if (!isUuid(customerId)) throw new NotFoundError();
  const data = parseInput(customerSchema, input);
  return prisma.$transaction(async (tx) => {
    const before = await tx.customer.findFirst({ where: { id: customerId, archivedAt: null } });
    if (!before) throw new NotFoundError();
    const next: Record<string, string | null> = {};
    const changes: Record<string, { from: string | null; to: string | null }> = {};
    for (const field of CUSTOMER_FIELDS) {
      const value = data[field] ?? null;
      if (before[field] !== value) {
        next[field] = value;
        changes[field] = { from: before[field], to: value };
      }
    }
    if (Object.keys(changes).length === 0) return before;
    const customer = await tx.customer.update({ where: { id: customerId }, data: next });
    await writeAudit(tx, { actorId: ctx.userId, action: "customer.updated", entityType: "customer", entityId: customerId, changes });
    return customer;
  });
}

// Takes a customer out of the lists. The record and everything linked to it
// stay. Refused while something of theirs is still open. The people of an
// archived customer can no longer use the portal (the identity module checks).
export async function archiveCustomer(ctx: AccessContext, customerId: string): Promise<void> {
  assertManagesCustomers(ctx);
  if (!isUuid(customerId)) throw new NotFoundError();
  const today = new Date(new Date().toISOString().slice(0, 10));
  await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, archivedAt: null },
      select: {
        name: true,
        _count: {
          select: {
            projects: { where: { archivedAt: null, status: { notIn: FINISHED_PROJECT_STATUSES } } },
            maintenanceRequests: { where: { status: { in: OPEN_REQUEST_STATUSES } } },
            maintenanceContracts: { where: { endedAt: null, OR: [{ endDate: null }, { endDate: { gte: today } }] } },
          },
        },
      },
    });
    if (!customer) throw new NotFoundError();
    const check = checkCustomerArchive({
      openProjects: customer._count.projects,
      openRequests: customer._count.maintenanceRequests,
      runningContracts: customer._count.maintenanceContracts,
    });
    if (!check.ok) throw new ValidationError(check.code, check.message);
    await tx.customer.update({ where: { id: customerId }, data: { archivedAt: new Date() } });
    await writeAudit(tx, { actorId: ctx.userId, action: "customer.archived", entityType: "customer", entityId: customerId, changes: { name: customer.name } });
  });
}

// ───────────── Contact persons (CUS-01) ─────────────

// One main contact per customer: naming another takes the mark from the first.
function clearMainContact(tx: Tx, customerId: string) {
  return tx.customerContact.updateMany({ where: { customerId, isPrimary: true, removedAt: null }, data: { isPrimary: false } });
}

export async function addCustomerContact(ctx: AccessContext, input: NewContactInput) {
  assertManagesCustomers(ctx);
  const { customerId, isPrimary, ...data } = parseInput(newContactSchema, input);
  if (!isUuid(customerId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    if (!(await findCustomerIn(tx, customerId))) throw new NotFoundError();
    if (isPrimary) await clearMainContact(tx, customerId);
    const contact = await tx.customerContact.create({ data: { ...data, customerId, isPrimary: isPrimary ?? false } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "customer.contact_added",
      entityType: "customer",
      entityId: customerId,
      changes: { contactId: contact.id, fullName: contact.fullName },
    });
    return contact;
  });
}

// A contact that is still listed, of a customer that is still in use.
async function contactIn(tx: Tx, contactId: string) {
  if (!isUuid(contactId)) throw new NotFoundError();
  const contact = await tx.customerContact.findFirst({ where: { id: contactId, removedAt: null, customer: { archivedAt: null } } });
  if (!contact) throw new NotFoundError();
  return contact;
}

// Replaces what is known of a contact with what the form holds.
export async function updateCustomerContact(ctx: AccessContext, contactId: string, input: ContactInput) {
  assertManagesCustomers(ctx);
  const { isPrimary, ...data } = parseInput(contactSchema, input);
  return prisma.$transaction(async (tx) => {
    const before = await contactIn(tx, contactId);
    if (isPrimary && !before.isPrimary) await clearMainContact(tx, before.customerId);
    const contact = await tx.customerContact.update({
      where: { id: contactId },
      data: {
        fullName: data.fullName,
        position: data.position ?? null,
        phone: data.phone ?? null,
        email: data.email ?? null,
        isPrimary: isPrimary ?? before.isPrimary,
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "customer.contact_updated",
      entityType: "customer",
      entityId: before.customerId,
      changes: { contactId, fullName: contact.fullName },
    });
    return contact;
  });
}

// Takes a contact off the customer's list. The row stays on record.
export async function removeCustomerContact(ctx: AccessContext, contactId: string): Promise<void> {
  assertManagesCustomers(ctx);
  await prisma.$transaction(async (tx) => {
    const contact = await contactIn(tx, contactId);
    await tx.customerContact.update({ where: { id: contactId }, data: { removedAt: new Date(), isPrimary: false } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "customer.contact_removed",
      entityType: "customer",
      entityId: contact.customerId,
      changes: { contactId, fullName: contact.fullName },
    });
  });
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

// Names for pickers in other modules (invoices), for people who manage
// customers or follow the finances.
export async function listCustomerOptions(ctx: AccessContext) {
  if (!can(ctx, "customer.manage") && !can(ctx, "finance.view")) throw new ForbiddenError();
  return prisma.customer.findMany({ where: { archivedAt: null }, orderBy: { name: "asc" }, take: 1000, select: { id: true, name: true } });
}

// Customers by name (header search). Nothing for people who do not manage customers.
export async function searchCustomers(ctx: AccessContext, q: string, most: number) {
  if (!can(ctx, "customer.manage")) return [];
  const rows = await prisma.customer.findMany({
    where: { archivedAt: null, name: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } },
    orderBy: { name: "asc" },
    take: most,
    select: { id: true, name: true, city: true },
  });
  return rows.map((row) => ({ id: row.id, name: row.name, detail: row.city ?? "" }));
}

// Where a customer is written to about money (payment reminders): the main
// contact's email and phone when there is one, otherwise the customer's own.
// For modules that send on the company's behalf; no right is needed to read
// it, so callers check their own.
export async function getBillingContact(customerId: string) {
  if (!isUuid(customerId)) return null;
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      name: true,
      phone: true,
      email: true,
      contacts: { where: { removedAt: null, isPrimary: true }, take: 1, select: { fullName: true, phone: true, email: true } },
    },
  });
  if (!customer) return null;
  const main = customer.contacts[0];
  return {
    customerName: customer.name,
    contactName: main?.fullName ?? null,
    email: main?.email || customer.email || null,
    phone: main?.phone || customer.phone || null,
  };
}

// The details printed at the top of a quote, invoice or statement.
export async function getBillingDetails(customerId: string) {
  if (!isUuid(customerId)) return null;
  return prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, name: true, address: true, city: true, phone: true, email: true, taxId: true },
  });
}

// Customers of the year for the annual report: names and cities of some
// customers, how many there are in all, and how many were added in the year.
export async function getCustomerYear(ctx: AccessContext, year: number, ids: string[]) {
  if (ctx.userType !== "internal") throw new ForbiddenError();
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year + 1, 0, 1));
  const [named, total, added, buildings] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids.filter(isUuid) } }, select: { id: true, name: true, city: true, customerType: true } }),
    prisma.customer.count({ where: { archivedAt: null } }),
    prisma.customer.count({ where: { createdAt: { gte: from, lt: to } } }),
    prisma.building.count({ where: { archivedAt: null } }),
  ]);
  return { names: new Map(named.map((row) => [row.id, row])), total, added, buildings };
}
