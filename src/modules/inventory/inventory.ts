import { z } from "zod";
import { fromMillis, toMillis } from "@/domain/money";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";

// Suppliers, stock and purchases (Module F). The quantity of an item is never
// stored or edited: it is the sum of its movements, and a mistake is corrected
// by another movement.

const manages = (ctx: AccessContext) => can(ctx, "inventory.manage");
function assertManages(ctx: AccessContext) {
  if (!manages(ctx)) throw new ForbiddenError();
}
const id = (message: string) => z.string().refine(isUuid, message);
const text = (max: number) => z.string().trim().max(max).optional().transform((value) => value || null);
const quantity = (message: string) => z.string().trim().regex(/^\d{1,10}(\.\d{1,3})?$/, message);
const positive = (value: string) => toMillis(value) > 0n;

// ───────────── Suppliers ─────────────

const supplierSchema = z.object({
  name: z.string().trim().min(1, "The supplier name is required.").max(200),
  contactName: text(200),
  phone: text(50),
  email: text(200),
  address: text(300),
  taxId: text(50),
  notes: text(2000),
});
export type SupplierInput = z.input<typeof supplierSchema>;

export async function listSuppliers(ctx: AccessContext) {
  assertManages(ctx);
  return prisma.supplier.findMany({ where: { archivedAt: null }, orderBy: { name: "asc" }, take: 500 });
}

// Names for pickers (stock, expenses).
export async function listSupplierOptions(ctx: AccessContext) {
  if (!manages(ctx) && !can(ctx, "finance.view")) throw new ForbiddenError();
  return prisma.supplier.findMany({ where: { archivedAt: null }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true } });
}

export async function saveSupplier(ctx: AccessContext, supplierId: string | null, input: SupplierInput) {
  assertManages(ctx);
  const data = parseInput(supplierSchema, input);
  if (supplierId !== null && !isUuid(supplierId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    const supplier = supplierId
      ? await tx.supplier.update({ where: { id: supplierId }, data }).catch(() => {
          throw new NotFoundError();
        })
      : await tx.supplier.create({ data });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: supplierId ? "supplier.updated" : "supplier.created",
      entityType: "supplier",
      entityId: supplier.id,
      changes: { name: supplier.name },
    });
    return supplier;
  });
}

export async function archiveSupplier(ctx: AccessContext, supplierId: string) {
  assertManages(ctx);
  if (!isUuid(supplierId)) throw new NotFoundError();
  await prisma.$transaction(async (tx) => {
    const done = await tx.supplier.updateMany({ where: { id: supplierId, archivedAt: null }, data: { archivedAt: new Date() } });
    if (done.count === 0) throw new NotFoundError();
    await writeAudit(tx, { actorId: ctx.userId, action: "supplier.archived", entityType: "supplier", entityId: supplierId });
  });
}

// ───────────── Places and items ─────────────

export async function listLocations(ctx: AccessContext) {
  assertManages(ctx);
  return prisma.stockLocation.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export async function addLocation(ctx: AccessContext, input: { name: string }) {
  assertManages(ctx);
  const data = parseInput(z.object({ name: z.string().trim().min(1, "Give the place a name.").max(100) }), input);
  return prisma.$transaction(async (tx) => {
    if (await tx.stockLocation.findUnique({ where: { name: data.name }, select: { id: true } })) {
      throw new ValidationError("location_exists", "A place with this name exists already.");
    }
    const location = await tx.stockLocation.create({ data });
    await writeAudit(tx, { actorId: ctx.userId, action: "stock_location.created", entityType: "stock_location", entityId: location.id, changes: data });
    return location;
  });
}

const itemSchema = z.object({
  sku: z.string().trim().min(1, "The item code is required.").max(60),
  name: z.string().trim().min(1, "The item name is required.").max(200),
  unit: z.string().trim().min(1).max(30).default("piece"),
  category: text(100),
  minQuantity: quantity("The minimum quantity is a number.").default("0"),
  supplierId: id("Unknown supplier.").optional(),
});
export type ItemInput = z.input<typeof itemSchema>;

export async function saveItem(ctx: AccessContext, itemId: string | null, input: ItemInput) {
  assertManages(ctx);
  const data = parseInput(itemSchema, input);
  if (itemId !== null && !isUuid(itemId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    const taken = await tx.inventoryItem.findUnique({ where: { sku: data.sku }, select: { id: true } });
    if (taken && taken.id !== itemId) throw new ValidationError("sku_taken", "Another item already has this code.");
    const values = { ...data, supplierId: data.supplierId ?? null };
    const item = itemId
      ? await tx.inventoryItem.update({ where: { id: itemId }, data: values }).catch(() => {
          throw new NotFoundError();
        })
      : await tx.inventoryItem.create({ data: values });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: itemId ? "inventory_item.updated" : "inventory_item.created",
      entityType: "inventory_item",
      entityId: item.id,
      changes: { sku: item.sku, name: item.name },
    });
    return item;
  });
}

// Every item with its quantity on hand, in all places and per place.
export async function listStock(ctx: AccessContext) {
  assertManages(ctx);
  const [items, sums, locations] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { archivedAt: null },
      orderBy: { name: "asc" },
      take: 1000,
      select: { id: true, sku: true, name: true, unit: true, category: true, minQuantity: true, supplierId: true, supplier: { select: { name: true } } },
    }),
    // Read from the levels the database keeps, not added up from every movement.
    prisma.stockLevel.findMany({ select: { itemId: true, locationId: true, quantity: true } }),
    prisma.stockLocation.findMany({ select: { id: true, name: true } }),
  ]);
  const placeName = new Map(locations.map((location) => [location.id, location.name]));
  return items.map((item) => {
    const places = sums
      .filter((sum) => sum.itemId === item.id)
      .map((sum) => ({ locationId: sum.locationId, name: placeName.get(sum.locationId) ?? "Unknown", millis: toMillis(sum.quantity.toFixed(3)) }))
      .filter((place) => place.millis !== 0n);
    const onHand = places.reduce((total, place) => total + place.millis, 0n);
    return {
      id: item.id,
      sku: item.sku,
      name: item.name,
      unit: item.unit,
      category: item.category,
      supplierId: item.supplierId,
      supplierName: item.supplier?.name ?? null,
      minQuantity: item.minQuantity.toFixed(3),
      onHand: fromMillis(onHand),
      low: onHand < toMillis(item.minQuantity.toFixed(3)) || (onHand === 0n && toMillis(item.minQuantity.toFixed(3)) > 0n),
      places: places.map((place) => ({ locationId: place.locationId, name: place.name, quantity: fromMillis(place.millis) })),
    };
  });
}

// Items under their minimum, for the dashboard. Nothing for people who do not manage stock.
export async function listLowStock(ctx: AccessContext) {
  return manages(ctx) ? (await listStock(ctx)).filter((item) => item.low) : [];
}

// ───────────── Movements ─────────────

async function lockItem(tx: Tx, itemId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "inventory_items" WHERE "id" = ${itemId}::uuid AND "archived_at" IS NULL FOR UPDATE`;
  if (rows.length === 0) throw new ValidationError("item_unknown", "Choose an item.");
}

async function onHand(tx: Tx, itemId: string, locationId: string): Promise<bigint> {
  const sum = await tx.stockMovement.aggregate({ where: { itemId, locationId }, _sum: { quantity: true } });
  return toMillis(sum._sum.quantity?.toFixed(3) ?? "0");
}

const purchaseSchema = z.object({
  supplierId: id("Choose a supplier."),
  purchaseDate: z.date({ error: "Choose the day of the purchase." }),
  note: text(1000),
  lines: z
    .array(
      z.object({
        itemId: id("Choose an item."),
        locationId: id("Choose where the stock goes."),
        quantity: quantity("The quantity is a number.").refine(positive, "The quantity must be above zero."),
        unitCost: quantity("The unit cost is a number."),
      }),
    )
    .min(1, "Add at least one item.")
    .max(30),
});

// A purchase puts stock in: one movement per line, all or nothing.
export async function recordPurchase(ctx: AccessContext, input: z.input<typeof purchaseSchema>) {
  assertManages(ctx);
  const data = parseInput(purchaseSchema, input);
  const total = data.lines.reduce((sum, line) => sum + (toMillis(line.quantity) * toMillis(line.unitCost) + 500n) / 1000n, 0n);
  return prisma.$transaction(async (tx) => {
    const reference = await nextReference(tx, "PO", { width: 4 });
    let purchase;
    try {
      purchase = await tx.purchase.create({
        data: {
          reference,
          supplierId: data.supplierId,
          purchaseDate: data.purchaseDate,
          note: data.note,
          total: fromMillis(total),
          createdById: ctx.userId,
          movements: {
            create: data.lines.map((line) => ({
              itemId: line.itemId,
              locationId: line.locationId,
              kind: "purchase",
              quantity: line.quantity,
              unitCost: line.unitCost,
              actorId: ctx.userId,
            })),
          },
        },
      });
    } catch {
      throw new ValidationError("purchase_invalid", "The supplier, an item or a place of this purchase does not exist.");
    }
    await writeAudit(tx, { actorId: ctx.userId, action: "purchase.recorded", entityType: "purchase", entityId: purchase.id, changes: { reference, total: fromMillis(total) } });
    return purchase;
  });
}

const issueSchema = z
  .object({
    itemId: id("Choose an item."),
    locationId: id("Choose where the stock is taken from."),
    quantity: quantity("The quantity is a number.").refine(positive, "The quantity must be above zero."),
    projectId: id("Unknown project.").optional(),
    elevatorId: id("Unknown elevator.").optional(),
    // The reference of a maintenance visit, as printed on it.
    interventionReference: z.string().trim().max(40).optional().transform((value) => value || undefined),
    note: text(1000),
  })
  .refine((data) => data.projectId || data.elevatorId || data.interventionReference, {
    message: "Say what the stock is for: a project, an elevator or a maintenance visit.",
  });

// Stock leaves for a project, an elevator or a maintenance visit. Refused when
// the place does not hold enough.
export async function issueStock(ctx: AccessContext, input: z.input<typeof issueSchema>) {
  assertManages(ctx);
  const data = parseInput(issueSchema, input);
  return prisma.$transaction(async (tx) => {
    await lockItem(tx, data.itemId);
    const wanted = toMillis(data.quantity);
    const available = await onHand(tx, data.itemId, data.locationId);
    if (available < wanted) throw new ValidationError("stock_short", `This place holds ${fromMillis(available)} only.`);
    // Valued at the cost of the last purchase of the item.
    const lastCost = await tx.stockMovement.findFirst({
      where: { itemId: data.itemId, kind: "purchase", unitCost: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { unitCost: true },
    });
    let movement;
    try {
      movement = await tx.stockMovement.create({
        data: {
          kind: data.interventionReference ? "intervention_use" : "allocation",
          quantity: fromMillis(-wanted),
          unitCost: lastCost?.unitCost ?? null,
          note: data.note,
          item: { connect: { id: data.itemId } },
          location: { connect: { id: data.locationId } },
          actor: { connect: { id: ctx.userId } },
          ...(data.projectId ? { project: { connect: { id: data.projectId } } } : {}),
          ...(data.elevatorId ? { elevator: { connect: { id: data.elevatorId } } } : {}),
          ...(data.interventionReference ? { intervention: { connect: { reference: data.interventionReference } } } : {}),
        },
      });
    } catch {
      throw new ValidationError("target_unknown", "The project, the elevator or the maintenance visit was not found. Check the reference.");
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "stock.issued",
      entityType: "inventory_item",
      entityId: data.itemId,
      projectId: data.projectId,
      changes: { quantity: data.quantity },
    });
    return movement;
  });
}

const adjustSchema = z.object({
  itemId: id("Choose an item."),
  locationId: id("Choose a place."),
  counted: quantity("The counted quantity is a number."),
  note: z.string().trim().min(1, "Say why the quantity is corrected.").max(1000),
});

// A count corrects the record: the difference is saved as a movement, with its reason.
export async function adjustStock(ctx: AccessContext, input: z.input<typeof adjustSchema>) {
  assertManages(ctx);
  const data = parseInput(adjustSchema, input);
  return prisma.$transaction(async (tx) => {
    await lockItem(tx, data.itemId);
    const difference = toMillis(data.counted) - (await onHand(tx, data.itemId, data.locationId));
    if (difference === 0n) throw new ValidationError("no_difference", "The count equals the quantity on record: nothing to correct.");
    const movement = await tx.stockMovement
      .create({ data: { itemId: data.itemId, locationId: data.locationId, kind: "adjustment", quantity: fromMillis(difference), note: data.note, actorId: ctx.userId } })
      .catch(() => {
        throw new ValidationError("place_unknown", "Choose a place.");
      });
    await writeAudit(tx, { actorId: ctx.userId, action: "stock.adjusted", entityType: "inventory_item", entityId: data.itemId, changes: { difference: fromMillis(difference), reason: data.note } });
    return movement;
  });
}

const transferSchema = z
  .object({
    itemId: id("Choose an item."),
    fromLocationId: id("Choose where the stock is."),
    toLocationId: id("Choose where the stock goes."),
    quantity: quantity("The quantity is a number.").refine(positive, "The quantity must be above zero."),
  })
  .refine((data) => data.fromLocationId !== data.toLocationId, { message: "Choose two different places." });

export async function transferStock(ctx: AccessContext, input: z.input<typeof transferSchema>) {
  assertManages(ctx);
  const data = parseInput(transferSchema, input);
  await prisma.$transaction(async (tx) => {
    await lockItem(tx, data.itemId);
    const wanted = toMillis(data.quantity);
    const available = await onHand(tx, data.itemId, data.fromLocationId);
    if (available < wanted) throw new ValidationError("stock_short", `This place holds ${fromMillis(available)} only.`);
    const line = { itemId: data.itemId, kind: "transfer", actorId: ctx.userId };
    await tx.stockMovement
      .createMany({
        data: [
          { ...line, locationId: data.fromLocationId, quantity: fromMillis(-wanted) },
          { ...line, locationId: data.toLocationId, quantity: data.quantity },
        ],
      })
      .catch(() => {
        throw new ValidationError("place_unknown", "Choose two places that exist.");
      });
    await writeAudit(tx, { actorId: ctx.userId, action: "stock.transferred", entityType: "inventory_item", entityId: data.itemId, changes: { quantity: data.quantity } });
  });
}

const movementRow = {
  id: true,
  kind: true,
  quantity: true,
  unitCost: true,
  note: true,
  createdAt: true,
  item: { select: { id: true, name: true, sku: true, unit: true } },
  location: { select: { name: true } },
  project: { select: { id: true, name: true } },
  elevator: { select: { id: true, reference: true } },
  intervention: { select: { reference: true } },
  purchase: { select: { reference: true } },
  actor: { select: { employeeProfile: { select: { fullName: true } } } },
} as const;

type MovementRow = Awaited<ReturnType<typeof prisma.stockMovement.findMany<{ select: typeof movementRow }>>>[number];

const shownMovement = (row: MovementRow) => ({
  id: row.id,
  kind: row.kind,
  quantity: row.quantity.toFixed(3),
  unitCost: row.unitCost?.toFixed(3) ?? null,
  note: row.note,
  at: row.createdAt,
  itemId: row.item.id,
  itemName: row.item.name,
  sku: row.item.sku,
  unit: row.item.unit,
  locationName: row.location.name,
  project: row.project,
  elevator: row.elevator,
  interventionReference: row.intervention?.reference ?? null,
  purchaseReference: row.purchase?.reference ?? null,
  actorName: row.actor.employeeProfile?.fullName ?? "Unknown",
});

// The newest movements, of every item or of one.
export async function listMovements(ctx: AccessContext, filter: { itemId?: string } = {}) {
  assertManages(ctx);
  const rows = await prisma.stockMovement.findMany({
    where: { itemId: filter.itemId && isUuid(filter.itemId) ? filter.itemId : undefined },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
    select: movementRow,
  });
  return rows.map(shownMovement);
}

// What a project or an elevator consumed (P6-004), for the people who follow
// stock, every project or the finances.
export async function listMaterialsOf(ctx: AccessContext, target: { projectId?: string; elevatorId?: string }) {
  if (!manages(ctx) && !can(ctx, "project.view_all") && !can(ctx, "finance.view")) return [];
  const targetId = target.projectId ?? target.elevatorId;
  if (!targetId || !isUuid(targetId)) throw new NotFoundError();
  const rows = await prisma.stockMovement.findMany({
    where: { ...(target.projectId ? { projectId: targetId } : { elevatorId: targetId }), kind: { in: ["allocation", "intervention_use"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
    select: movementRow,
  });
  return rows.map(shownMovement);
}

export async function listPurchases(ctx: AccessContext) {
  assertManages(ctx);
  const rows = await prisma.purchase.findMany({
    orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: { id: true, reference: true, purchaseDate: true, total: true, note: true, supplier: { select: { name: true } }, _count: { select: { movements: true } } },
  });
  return rows.map((row) => ({ id: row.id, reference: row.reference, date: row.purchaseDate, total: row.total.toFixed(3), note: row.note, supplierName: row.supplier.name, lines: row._count.movements }));
}

// The cost of what each project consumed, at the cost of the last purchase
// when it left the stock. For the finance reports.
export async function sumMaterialCostByProject(ctx: AccessContext): Promise<Record<string, string>> {
  if (!can(ctx, "finance.view")) throw new ForbiddenError();
  const rows = await prisma.$queryRaw<{ project_id: string; cost: { toFixed(digits: number): string } | null }[]>`
    SELECT "project_id", ROUND(SUM(-"quantity" * COALESCE("unit_cost", 0)), 3) AS cost
    FROM "stock_movements"
    WHERE "project_id" IS NOT NULL AND "kind" IN ('allocation', 'intervention_use')
    GROUP BY "project_id"`;
  return Object.fromEntries(rows.map((row) => [row.project_id, row.cost ? String(row.cost.toFixed(3)) : "0.000"]));
}
