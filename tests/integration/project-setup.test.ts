import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { createBuilding, createCustomer } from "@/server/services/customers";
import { createProject, getProject } from "@/server/services/projects";
import { actor } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

// One step instead of three screens: a project can bring its customer, its
// building and its elevators with it.
describe("creating a project in one step", () => {
  it("creates the customer, the building and the project together", async () => {
    const admin = await actor("admin");

    const project = await createProject(admin.ctx, {
      name: "Marina Bay lifts",
      newCustomer: { name: "Marina Bay Hotel", customerType: "hotel", city: "Sousse" },
      newBuilding: { name: "North wing" },
    });

    const detail = await getProject(admin.ctx, project.id);
    expect(detail.customer.name).toBe("Marina Bay Hotel");
    expect(detail.building.name).toBe("North wing");
    expect(await prisma.customer.count()).toBe(1);
    expect(await prisma.building.count()).toBe(1);
    const audit = await prisma.auditLog.findMany({ orderBy: { createdAt: "asc" }, select: { action: true } });
    expect(audit.map((a) => a.action)).toEqual(["customer.created", "building.created", "project.created"]);
  });

  it("adds a new building to an existing customer", async () => {
    const admin = await actor("admin");
    const customer = await createCustomer(admin.ctx, { name: "Hotel A" });

    const project = await createProject(admin.ctx, {
      name: "Annex lifts",
      customerId: customer.id,
      newBuilding: { name: "Annex", city: "Tunis" },
    });

    const detail = await getProject(admin.ctx, project.id);
    expect(detail.customer.id).toBe(customer.id);
    expect(detail.building).toMatchObject({ name: "Annex", city: "Tunis" });
  });

  it("creates the planned elevators asked for", async () => {
    const admin = await actor("admin");

    const project = await createProject(admin.ctx, {
      name: "Tower lifts",
      newCustomer: { name: "Tower Offices" },
      newBuilding: { name: "Tower" },
      elevatorCount: 3,
    });

    const detail = await getProject(admin.ctx, project.id);
    expect(detail.elevators.map((e) => e.status)).toEqual(["planned", "planned", "planned"]);
    expect(new Set(detail.elevators.map((e) => e.reference)).size).toBe(3);
  });

  it("saves nothing when the project itself is invalid", async () => {
    const admin = await actor("admin");
    await expect(
      createProject(admin.ctx, { name: " ", newCustomer: { name: "Ghost Hotel" }, newBuilding: { name: "Ghost wing" } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(await prisma.customer.count()).toBe(0);
    expect(await prisma.building.count()).toBe(0);
  });

  it("requires a building for a new customer", async () => {
    const admin = await actor("admin");
    await expect(createProject(admin.ctx, { name: "No site", newCustomer: { name: "Hotel B" } })).rejects.toMatchObject({
      code: "invalid_input",
      message: "Choose a building or add a new one.",
    });
    expect(await prisma.customer.count()).toBe(0);
  });

  it("requires a customer", async () => {
    const admin = await actor("admin");
    await expect(createProject(admin.ctx, { name: "Nobody", newBuilding: { name: "Somewhere" } })).rejects.toMatchObject({
      code: "invalid_input",
      message: "Choose a customer or add a new one.",
    });
  });

  it("refuses a new customer from someone who may create projects but not customers", async () => {
    const admin = await actor("admin");
    const customer = await createCustomer(admin.ctx, { name: "Existing" });
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main" });
    const limited = await actor("technician");
    const ctx = { ...limited.ctx, permissions: new Set([...limited.ctx.permissions, "project.create" as const]) };

    await expect(
      createProject(ctx, { name: "Sneaky", newCustomer: { name: "New One" }, newBuilding: { name: "Site" } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(await prisma.customer.count()).toBe(1);

    // With existing records the same person succeeds.
    const ok = await createProject(ctx, { name: "Allowed", customerId: customer.id, buildingId: building.id });
    expect(ok.reference).toMatch(/^PRJ-/);
  });
});

describe("project lifecycle", () => {
  it("shows the configured stages in order, with the project at the first one", async () => {
    const admin = await actor("admin");
    const project = await createProject(admin.ctx, {
      name: "Staged",
      newCustomer: { name: "Stage Hotel" },
      newBuilding: { name: "Main" },
    });

    const detail = await getProject(admin.ctx, project.id);

    expect(detail.stages).toHaveLength(11);
    expect(detail.stages[0]).toEqual({ key: "initial_request", label: "Initial request" });
    expect(detail.stages.at(-1)?.key).toBe("maintenance");
    expect(detail.stages.findIndex((s) => s.key === detail.stage.key)).toBe(0);
  });
});
