import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { createBuilding, createCustomer, getCustomer, listCustomers } from "@/modules/customers";
import { getAdminDashboard } from "@/modules/dashboard";
import { addElevator, createProject, getProject, listProjectBilling, listProjects, setElevatorStatus } from "@/modules/projects";
import { actor } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const YEAR = new Date().getFullYear();
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);

async function hotel(ctx: Awaited<ReturnType<typeof actor>>["ctx"], name = "Royal Palace Hotel") {
  const customer = await createCustomer(ctx, { name, customerType: "hotel", city: "Tunis", phone: "+216 71 000 000" });
  const building = await createBuilding(ctx, { customerId: customer.id, name: `${name} main tower`, city: "Tunis" });
  return { customer, building };
}

describe("customers and buildings", () => {
  it("lets an admin create a customer with a building and find both again", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);

    expect((await listCustomers(admin.ctx)).map((c) => c.name)).toEqual(["Royal Palace Hotel"]);
    const detail = await getCustomer(admin.ctx, customer.id);
    expect(detail.buildings.map((b) => b.id)).toEqual([building.id]);
    expect(detail.city).toBe("Tunis");
  });

  it("audits the creation of a customer", async () => {
    const admin = await actor("admin");
    const { customer } = await hotel(admin.ctx);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "customer", entityId: customer.id } });
    expect(audit.map((a) => [a.action, a.actorId])).toEqual([["customer.created", admin.user.id]]);
  });

  it("refuses a customer without a name", async () => {
    const admin = await actor("admin");
    await expect(createCustomer(admin.ctx, { name: "  " })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("refuses a project chief who tries to create or list customers", async () => {
    const chief = await actor("project_chief");
    await expect(createCustomer(chief.ctx, { name: "Hotel X" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listCustomers(chief.ctx)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await prisma.customer.count()).toBe(0);
  });

  it("reports an unknown customer as not found", async () => {
    const admin = await actor("admin");
    await expect(getCustomer(admin.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("projects", () => {
  it("creates a project with a reference, linked to its customer and building", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);

    const project = await createProject(admin.ctx, {
      name: "Royal Palace Hotel — 4 passenger lifts",
      customerId: customer.id,
      buildingId: building.id,
      startDate: day(-10),
      expectedEndDate: day(90),
      contractValue: "485000.500",
    });

    expect(project.reference).toBe(`PRJ-${YEAR}-0001`);
    const detail = await getProject(admin.ctx, project.id);
    expect(detail.customer.name).toBe("Royal Palace Hotel");
    expect(detail.building.name).toBe("Royal Palace Hotel main tower");
    expect(detail.status).toBe("active");
    expect(detail.stage.key).toBe("initial_request");
    expect(detail.contractValue).toBe("485000.5");
  });

  it("numbers projects in sequence and lists the newest first", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const input = { customerId: customer.id, buildingId: building.id };
    await createProject(admin.ctx, { ...input, name: "First" });
    await createProject(admin.ctx, { ...input, name: "Second" });

    const list = await listProjects(admin.ctx);
    expect(list.map((p) => [p.reference, p.name])).toEqual([
      [`PRJ-${YEAR}-0002`, "Second"],
      [`PRJ-${YEAR}-0001`, "First"],
    ]);
    expect(list[0].customerName).toBe("Royal Palace Hotel");
  });

  it("refuses a building that belongs to another customer", async () => {
    const admin = await actor("admin");
    const a = await hotel(admin.ctx, "Hotel A");
    const b = await hotel(admin.ctx, "Hotel B");
    await expect(
      createProject(admin.ctx, { name: "Mixed up", customerId: a.customer.id, buildingId: b.building.id }),
    ).rejects.toMatchObject({ code: "building_not_of_customer" });
    expect(await prisma.project.count()).toBe(0);
  });

  it("refuses an expected end date before the start date", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    await expect(
      createProject(admin.ctx, {
        name: "Backwards",
        customerId: customer.id,
        buildingId: building.id,
        startDate: day(10),
        expectedEndDate: day(1),
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("refuses a project chief who tries to create a project", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { customer, building } = await hotel(admin.ctx);
    await expect(
      createProject(chief.ctx, { name: "Not allowed", customerId: customer.id, buildingId: building.id }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("hides every project from a chief who is not assigned to it", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, { name: "Hidden", customerId: customer.id, buildingId: building.id });

    expect(await listProjects(chief.ctx)).toEqual([]);
    await expect(getProject(chief.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("does not show the contract value to someone without financial or project-management rights", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, {
      name: "Priced",
      customerId: customer.id,
      buildingId: building.id,
      contractValue: "1000",
    });
    // A viewer who can see all projects but neither creates them nor holds finance rights.
    const viewer = await actor("technician");
    const viewerCtx = { ...viewer.ctx, permissions: new Set([...viewer.ctx.permissions, "project.view_all" as const]) };

    expect((await getProject(viewerCtx, project.id)).contractValue).toBeNull();
  });
});

describe("elevators", () => {
  it("adds several elevators to a project, each with its own reference and the planned status", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, { name: "Lifts", customerId: customer.id, buildingId: building.id });

    await addElevator(admin.ctx, { projectId: project.id, elevatorType: "traction_mr", capacityKg: 1000, floorsServed: 12 });
    await addElevator(admin.ctx, { projectId: project.id, elevatorType: "goods", manufacturer: "Example Lifts" });

    const detail = await getProject(admin.ctx, project.id);
    expect(detail.elevators.map((e) => [e.reference, e.elevatorType, e.status])).toEqual([
      [`ELV-${YEAR}-0001`, "traction_mr", "planned"],
      [`ELV-${YEAR}-0002`, "goods", "planned"],
    ]);
    const stored = await prisma.elevator.findMany();
    expect(stored.every((e) => e.buildingId === building.id)).toBe(true);
  });

  it("creates the elevators with the project, each with its type and serial number", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, {
      name: "Lifts",
      customerId: customer.id,
      buildingId: building.id,
      elevators: [
        { elevatorType: "traction_mrl", serialNumber: "SN-1", manufacturer: "Example Lifts" },
        { elevatorType: "hydraulic" },
      ],
    });
    const detail = await getProject(admin.ctx, project.id);
    expect(detail.elevators.map((e) => [e.elevatorType, e.serialNumber, e.status])).toEqual([
      ["traction_mrl", "SN-1", "planned"],
      ["hydraulic", null, "planned"],
    ]);
  });

  it("refuses an elevator type outside the list and a serial number given twice", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const base = { name: "Lifts", customerId: customer.id, buildingId: building.id };
    await expect(createProject(admin.ctx, { ...base, elevators: [{ elevatorType: "Passenger" as never }] })).rejects.toThrow(/type of the elevator/);
    await expect(
      createProject(admin.ctx, { ...base, elevators: [{ elevatorType: "goods", serialNumber: "A1" }, { elevatorType: "goods", serialNumber: "a1" }] }),
    ).rejects.toThrow(/same serial number/);
    expect(await prisma.project.count()).toBe(0);
  });

  it("keeps each elevator's price for the invoice and hides it from a chief", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, {
      name: "Lifts",
      customerId: customer.id,
      buildingId: building.id,
      elevators: [{ elevatorType: "hydraulic", unitPrice: "26400.500" }],
    });
    expect((await getProject(admin.ctx, project.id)).elevators[0].unitPrice).toBe("26400.500");
    const billing = await listProjectBilling(admin.ctx);
    expect(billing.find((row) => row.id === project.id)?.elevators[0]).toMatchObject({ elevatorType: "hydraulic", unitPrice: "26400.500" });
    await expect(listProjectBilling(chief.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("refuses a project chief who tries to add an elevator", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { customer, building } = await hotel(admin.ctx);
    const project = await createProject(admin.ctx, { name: "Lifts", customerId: customer.id, buildingId: building.id });
    await expect(addElevator(chief.ctx, { projectId: project.id, elevatorType: "traction_mr" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});

describe("admin dashboard", () => {
  it("counts projects and elevators from the database", async () => {
    const admin = await actor("admin");
    const { customer, building } = await hotel(admin.ctx);
    const input = { customerId: customer.id, buildingId: building.id };
    const onTime = await createProject(admin.ctx, { ...input, name: "On time", expectedEndDate: day(30) });
    await createProject(admin.ctx, { ...input, name: "Late", startDate: day(-60), expectedEndDate: day(-5) });
    await addElevator(admin.ctx, { projectId: onTime.id, elevatorType: "traction_mr" });
    await addElevator(admin.ctx, { projectId: onTime.id, elevatorType: "traction_mr" });

    const dashboard = await getAdminDashboard(admin.ctx);

    expect(dashboard.projects).toMatchObject({ active: 2, delayed: 1, completed: 0 });
    expect(dashboard.elevators).toMatchObject({ total: 2, installing: 0 });
    expect(dashboard.recentProjects?.map((p) => p.name)).toEqual(["Late", "On time"]);
    expect(dashboard.delayedProjects?.map((p) => p.name)).toEqual(["Late"]);
  });

  it("leaves out project figures for a role that cannot see projects", async () => {
    const finance = await actor("finance");
    const dashboard = await getAdminDashboard(finance.ctx);
    expect(dashboard.projects).toBeNull();
    expect(dashboard.employees).toBeNull();
  });

  it("counts employees for an account administrator", async () => {
    const admin = await actor("admin");
    const dashboard = await getAdminDashboard(admin.ctx);
    expect(dashboard.employees).toMatchObject({ active: 1, invited: 0, deactivated: 0 });
  });
});

describe("elevator status", () => {
  async function liftOnProject() {
    const admin = await actor("admin");
    const project = await createProject(admin.ctx, { name: "Tower lifts", newCustomer: { name: "T" }, newBuilding: { name: "T" } });
    const lift = await addElevator(admin.ctx, { projectId: project.id });
    return { admin, project, lift };
  }

  it("an administrator moves an elevator through its statuses; the change is audited", async () => {
    const { admin, project, lift } = await liftOnProject();

    await setElevatorStatus(admin.ctx, { elevatorId: lift.id, status: "installation_in_progress" });

    expect((await getProject(admin.ctx, project.id)).elevators[0].status).toBe("installation_in_progress");
    const audit = await prisma.auditLog.findFirst({ where: { action: "elevator.status_changed", entityId: lift.id } });
    expect(audit).toMatchObject({ actorId: admin.user.id, changes: { from: "planned", to: "installation_in_progress" } });
  });

  it("refuses an unknown status and people who may not edit projects", async () => {
    const { admin, lift } = await liftOnProject();
    const chief = await actor("project_chief");
    await expect(setElevatorStatus(admin.ctx, { elevatorId: lift.id, status: "flying" as never })).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(setElevatorStatus(chief.ctx, { elevatorId: lift.id, status: "operational" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
