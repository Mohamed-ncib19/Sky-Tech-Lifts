import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { actor } from "../helpers/factories";
import { createProject } from "@/modules/projects";
import { getElevator, updateElevatorProfile } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";

// The technical profile of an elevator (P3-001): editable by someone who may
// create projects, audited, scoped to the viewer's projects.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Profile Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Profile lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 1,
  });
  const [elevator] = await prisma.elevator.findMany({ where: { projectId: project.id }, orderBy: { reference: "asc" } });
  return { admin, elevator };
}

describe("updateElevatorProfile", () => {
  it("updates every profile field and records the change in the audit log", async () => {
    const { admin, elevator } = await world();
    await updateElevatorProfile(admin.ctx, elevator.id, {
      elevatorType: "traction_mrl",
      manufacturer: "Otis",
      model: "Gen2",
      serialNumber: "SN-12345",
      capacityKg: 1000,
      capacityPassengers: 13,
      floorsServed: 10,
      speedMps: 1.5,
      installationDate: new Date("2027-01-15T00:00:00Z"),
      warrantyStart: new Date("2027-02-01T00:00:00Z"),
      warrantyEnd: new Date("2028-02-01T00:00:00Z"),
      specifications: "control panel: Schneider\ndoor type: sliding",
    });

    const updated = await getElevator(admin.ctx, elevator.id);
    expect(updated.elevatorType).toBe("traction_mrl");
    expect(updated.manufacturer).toBe("Otis");
    expect(updated.model).toBe("Gen2");
    expect(updated.serialNumber).toBe("SN-12345");
    expect(updated.capacityKg).toBe(1000);
    expect(updated.capacityPassengers).toBe(13);
    expect(updated.floorsServed).toBe(10);
    expect(updated.speedMps).toBe("1.5");
    expect(updated.installationDate).toEqual(new Date("2027-01-15T00:00:00.000Z"));
    expect(updated.warrantyStart).toEqual(new Date("2027-02-01T00:00:00.000Z"));
    expect(updated.warrantyEnd).toEqual(new Date("2028-02-01T00:00:00.000Z"));
    const specs = [...updated.specifications].sort((a, b) => a.name.localeCompare(b.name));
    expect(specs).toEqual([
      { name: "control panel", value: "Schneider" },
      { name: "door type", value: "sliding" },
    ]);

    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "elevator", entityId: elevator.id, action: "elevator.updated" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit!.actorId).toBe(admin.user.id);
  });

  it("refuses a user who may not create projects", async () => {
    const chief = await actor("project_chief");
    const { elevator } = await world();
    await expect(updateElevatorProfile(chief.ctx, elevator.id, { manufacturer: "Otis" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("is not found for an unknown elevator", async () => {
    const { admin } = await world();
    await expect(
      updateElevatorProfile(admin.ctx, "00000000-0000-0000-0000-000000000000", { manufacturer: "Otis" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("keeps unspecified fields unchanged", async () => {
    const { admin, elevator } = await world();
    await updateElevatorProfile(admin.ctx, elevator.id, { manufacturer: "Otis" });
    const updated = await getElevator(admin.ctx, elevator.id);
    expect(updated.manufacturer).toBe("Otis");
    expect(updated.elevatorType).toBeNull();
  });
});
