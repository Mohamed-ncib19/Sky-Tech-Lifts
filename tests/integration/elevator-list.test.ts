import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import { assignToProject, createProject, listElevatorFilterOptions, listElevators, setElevatorStatus } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Every elevator across projects (P2-020), narrowed by status and building,
// and never more than the viewer may see.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const make = async (customerName: string, projectName: string, elevatorCount: number) => {
    const customer = await createCustomer(admin.ctx, { name: customerName });
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: `${customerName} tower` });
    const project = await createProject(admin.ctx, { name: projectName, customerId: customer.id, buildingId: building.id, elevatorCount });
    return { customer, building, project };
  };
  const royal = await make("Royal Palace Hotel", "Royal lifts", 2);
  const lac = await make("Lac Residence", "Lac lift", 1);
  await assignToProject(admin.ctx, { projectId: lac.project.id, userId: chief.user.id, role: "chief" });
  const [first] = await prisma.elevator.findMany({ where: { projectId: royal.project.id }, orderBy: { reference: "asc" } });
  await setElevatorStatus(admin.ctx, { elevatorId: first.id, status: "operational" });
  return { admin, chief, royal, lac, first };
}

describe("the list of elevators", () => {
  it("shows every elevator with its building, customer, project and status, by reference", async () => {
    const { admin, royal, lac, first } = await world();
    const list = await listElevators(admin.ctx);

    expect(list).toHaveLength(3);
    expect(list.map((elevator) => elevator.reference)).toEqual([...list.map((elevator) => elevator.reference)].sort());
    expect(list[0]).toMatchObject({
      id: first.id,
      status: "operational",
      buildingName: "Royal Palace Hotel tower",
      customerName: "Royal Palace Hotel",
      projectId: royal.project.id,
      projectName: "Royal lifts",
    });
    expect(list[2]).toMatchObject({ status: "planned", customerName: "Lac Residence", projectId: lac.project.id });
  });

  it("is narrowed by status and by building", async () => {
    const { admin, royal, lac, first } = await world();
    expect((await listElevators(admin.ctx, { status: "operational" })).map((elevator) => elevator.id)).toEqual([first.id]);
    expect(await listElevators(admin.ctx, { status: "out_of_service" })).toEqual([]);
    expect(await listElevators(admin.ctx, { buildingId: lac.building.id })).toHaveLength(1);
    expect(await listElevators(admin.ctx, { buildingId: royal.building.id, status: "planned" })).toHaveLength(1);
    await expect(listElevators(admin.ctx, { status: "broken" as never })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(listElevators(admin.ctx, { buildingId: "x" })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("shows a chief only the elevators of their projects, whatever is asked", async () => {
    const { chief, royal, lac } = await world();
    expect((await listElevators(chief.ctx)).map((elevator) => elevator.projectId)).toEqual([lac.project.id]);
    expect(await listElevators(chief.ctx, { buildingId: royal.building.id })).toEqual([]);
    expect((await listElevatorFilterOptions(chief.ctx)).buildings.map((building) => building.name)).toEqual(["Lac Residence, Lac Residence tower"]);
  });

  it("offers the buildings that have an elevator, by customer and name", async () => {
    const { admin } = await world();
    const customer = await createCustomer(admin.ctx, { name: "Empty customer" });
    await createBuilding(admin.ctx, { customerId: customer.id, name: "No lift here" });
    expect((await listElevatorFilterOptions(admin.ctx)).buildings.map((building) => building.name)).toEqual([
      "Lac Residence, Lac Residence tower",
      "Royal Palace Hotel, Royal Palace Hotel tower",
    ]);
  });

  it("is refused to a client: the portal has its own view of their elevators", async () => {
    const { admin, royal } = await world();
    const { user } = await createClientUser(admin.ctx, {
      customerId: royal.customer.id,
      fullName: "Nora Client",
      email: "nora@royal.example",
      access: { kind: "password", password: "Client-initial-7" },
    });
    const client = (await loadAccessContext(prisma, user.id))!;
    await expect(listElevators(client)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listElevatorFilterOptions(client)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
