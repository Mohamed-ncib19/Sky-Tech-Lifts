import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createProject } from "@/modules/projects";
import { addAfterSalesNote, getHandover, recordHandover } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Handover of a completed project (P6-009).

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Handover Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Handover lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 1,
  });
  return { admin, customer, building, project };
}

describe("handover", () => {
  it("cannot record handover unless project is completed", async () => {
    const { admin, project } = await world();
    const res = await getHandover(admin.ctx, project.id);
    expect(res.eligible).toBe(false);
    await expect(
      recordHandover(admin.ctx, {
        projectId: project.id,
        handoverDate: new Date("2027-03-01T00:00:00Z"),
        receivedByName: "Alice",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});