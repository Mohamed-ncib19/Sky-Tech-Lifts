import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actor } from "../helpers/factories";
import {
  addLocation,
  adjustStock,
  archiveSupplier,
  issueStock,
  listLowStock,
  listMovements,
  listStock,
  listSuppliers,
  recordPurchase,
  saveItem,
  saveSupplier,
  transferStock,
} from "@/modules/inventory";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createProject } from "@/modules/projects";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";

// Suppliers and stock (Module F, P6-001 / P6-002): suppliers, places, items,
// purchases and issues. Quantity is never edited: it is the sum of movements.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const stockkeeper = await actor("admin");
  const customer = await createCustomer(stockkeeper.ctx, { name: "Stock Hotel" });
  const building = await createBuilding(stockkeeper.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(stockkeeper.ctx, {
    name: "Stock lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 0,
  });
  return { stockkeeper, customer, building, project };
}

describe("suppliers", () => {
  it("creates, lists, edits and archives a supplier", async () => {
    const { stockkeeper } = await world();
    const created = await saveSupplier(stockkeeper.ctx, null, { name: "Otis", contactName: "Sam" });
    expect(created.name).toBe("Otis");

    const list = await listSuppliers(stockkeeper.ctx);
    expect(list.map((s) => s.name)).toContain("Otis");

    const updated = await saveSupplier(stockkeeper.ctx, created.id, { name: "Otis Elevator" });
    expect(updated.name).toBe("Otis Elevator");

    await archiveSupplier(stockkeeper.ctx, created.id);
    const after = await listSuppliers(stockkeeper.ctx);
    expect(after.map((s) => s.id)).not.toContain(created.id);
  });

  it("is refused to a technician", async () => {
    await world();
    const tech = await actor("technician");
    await expect(saveSupplier(tech.ctx, null, { name: "x" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("places and items", () => {
  it("adds a place and an item, and the item starts at zero", async () => {
    const { stockkeeper } = await world();
    const place = await addLocation(stockkeeper.ctx, { name: "Warehouse A" });
    expect(place.name).toBe("Warehouse A");

    const item = await saveItem(stockkeeper.ctx, null, { sku: "MOTOR-1", name: "Motor", unit: "piece", minQuantity: "5" });
    expect(item.sku).toBe("MOTOR-1");

    const stock = await listStock(stockkeeper.ctx);
    const row = stock.find((s) => s.id === item.id);
    expect(row!.onHand).toBe("0.000");
    expect(row!.low).toBe(true);
  });

  it("refuses a duplicate SKU", async () => {
    const { stockkeeper } = await world();
    await saveItem(stockkeeper.ctx, null, { sku: "DUP", name: "One" });
    await expect(saveItem(stockkeeper.ctx, null, { sku: "DUP", name: "Two" })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("stock movements", () => {
  it("keeps quantity equal to the sum of movements, and refuses over-issue", async () => {
    const { stockkeeper, project } = await world();
    const place = await addLocation(stockkeeper.ctx, { name: "Warehouse A" });
    const item = await saveItem(stockkeeper.ctx, null, { sku: "MOTOR-1", name: "Motor", unit: "piece", minQuantity: "0" });

    const supplier = await saveSupplier(stockkeeper.ctx, null, { name: "Parts Co" });
    await recordPurchase(stockkeeper.ctx, {
      supplierId: supplier.id,
      purchaseDate: new Date("2027-01-10T00:00:00Z"),
      lines: [{ itemId: item.id, locationId: place.id, quantity: "10", unitCost: "100" }],
    });

    // Issue 4 to the project.
    await issueStock(stockkeeper.ctx, {
      itemId: item.id,
      locationId: place.id,
      quantity: "4",
      projectId: project.id,
      note: "For lift 1",
    });

    const stock = await listStock(stockkeeper.ctx);
    const row = stock.find((s) => s.id === item.id)!;
    expect(row.onHand).toBe("6.000");
    expect(row.low).toBe(false);

    // Movements: +10 purchase, -4 issue.
    const moves = await listMovements(stockkeeper.ctx, { itemId: item.id });
    expect(moves).toHaveLength(2);
    expect(moves[0].quantity).toBe("-4.000");
    expect(moves[1].quantity).toBe("10.000");

    // Issuing 7 more than the 6 on hand is refused.
    await expect(
      issueStock(stockkeeper.ctx, { itemId: item.id, locationId: place.id, quantity: "7", projectId: project.id }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("a count correction is a movement that brings quantity to the counted value", async () => {
    const { stockkeeper } = await world();
    const place = await addLocation(stockkeeper.ctx, { name: "Warehouse B" });
    const item = await saveItem(stockkeeper.ctx, null, { sku: "COUNT-1", name: "Counter", unit: "piece", minQuantity: "0" });
    const supplier = await saveSupplier(stockkeeper.ctx, null, { name: "Parts Co" });
    await recordPurchase(stockkeeper.ctx, {
      supplierId: supplier.id,
      purchaseDate: new Date("2027-01-10T00:00:00Z"),
      lines: [{ itemId: item.id, locationId: place.id, quantity: "10", unitCost: "1" }],
    });

    // Count says 3: record a -7 adjustment.
    await adjustStock(stockkeeper.ctx, { itemId: item.id, locationId: place.id, counted: "3", note: "Miscount" });
    const stock = await listStock(stockkeeper.ctx);
    const row = stock.find((s) => s.id === item.id)!;
    expect(row.onHand).toBe("3.000");
  });

  it("transferring moves stock between places, total unchanged", async () => {
    const { stockkeeper } = await world();
    const from = await addLocation(stockkeeper.ctx, { name: "From" });
    const to = await addLocation(stockkeeper.ctx, { name: "To" });
    const item = await saveItem(stockkeeper.ctx, null, { sku: "TR-1", name: "Transfer", unit: "piece", minQuantity: "0" });
    const supplier = await saveSupplier(stockkeeper.ctx, null, { name: "Parts Co" });
    await recordPurchase(stockkeeper.ctx, {
      supplierId: supplier.id,
      purchaseDate: new Date("2027-01-10T00:00:00Z"),
      lines: [{ itemId: item.id, locationId: from.id, quantity: "5", unitCost: "1" }],
    });

    await transferStock(stockkeeper.ctx, { itemId: item.id, fromLocationId: from.id, toLocationId: to.id, quantity: "2" });

    const stock = await listStock(stockkeeper.ctx);
    const row = stock.find((s) => s.id === item.id)!;
    expect(row.onHand).toBe("5.000");
    expect(row.places.map((p) => ({ name: p.name, quantity: p.quantity }))).toEqual([
      { name: "From", quantity: "3.000" },
      { name: "To", quantity: "2.000" },
    ]);
  });
});

describe("low stock", () => {
  it("reports items below their minimum", async () => {
    const { stockkeeper } = await world();
    const place = await addLocation(stockkeeper.ctx, { name: "Warehouse C" });
    const item = await saveItem(stockkeeper.ctx, null, { sku: "LOW-1", name: "Low", unit: "piece", minQuantity: "10" });
    const supplier = await saveSupplier(stockkeeper.ctx, null, { name: "Parts Co" });
    await recordPurchase(stockkeeper.ctx, {
      supplierId: supplier.id,
      purchaseDate: new Date("2027-01-10T00:00:00Z"),
      lines: [{ itemId: item.id, locationId: place.id, quantity: "3", unitCost: "1" }],
    });

    const low = await listLowStock(stockkeeper.ctx);
    expect(low.map((i) => i.id)).toContain(item.id);
  });
});
