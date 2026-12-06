import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { assignToProject, createProject, listProjectFilterOptions, listProjects } from "@/modules/projects";
import { prisma } from "@/server/db";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The project list narrowed down (P2-006): by words, by status, by customer and
// by the person who manages or leads the project. Filters never widen what the
// viewer may see.

beforeAll(seedAccessControl);
beforeEach(resetDb);

type Actor = Awaited<ReturnType<typeof actor>>;

async function world() {
  const admin = await actor("admin");
  const manager = await actor("project_manager");
  const chief = await actor("project_chief");
  const make = async (customerName: string, projectName: string) => {
    const customer = await createCustomer(admin.ctx, { name: customerName });
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: `${customerName} tower` });
    const project = await createProject(admin.ctx, { name: projectName, customerId: customer.id, buildingId: building.id });
    return { customer, project };
  };
  const royal = await make("Royal Palace Hotel", "Panoramic lift");
  const lac = await make("Lac Residence", "Service lift");
  const second = await createProject(admin.ctx, {
    name: "Goods lift",
    customerId: lac.customer.id,
    buildingId: (await prisma.building.findFirstOrThrow({ where: { customerId: lac.customer.id } })).id,
  });
  await assignToProject(admin.ctx, { projectId: royal.project.id, userId: manager.user.id, role: "manager" });
  await assignToProject(admin.ctx, { projectId: lac.project.id, userId: chief.user.id, role: "chief" });
  await prisma.project.update({ where: { id: second.id }, data: { status: "on_hold" } });
  return { admin, manager, chief, royal, lac, second };
}
const names = async (who: Actor, filter?: Parameters<typeof listProjects>[1]) => (await listProjects(who.ctx, filter)).map((project) => project.name).sort();

describe("the project list", () => {
  it("shows everything the viewer may see when nothing is asked", async () => {
    const { admin } = await world();
    expect(await names(admin)).toEqual(["Goods lift", "Panoramic lift", "Service lift"]);
    expect(await names(admin, {})).toEqual(["Goods lift", "Panoramic lift", "Service lift"]);
  });

  it("is narrowed by words found in the name, the reference or the customer, whatever the case", async () => {
    const { admin, royal } = await world();
    expect(await names(admin, { q: "panoramic" })).toEqual(["Panoramic lift"]);
    expect(await names(admin, { q: "  LAC resid " })).toEqual(["Goods lift", "Service lift"]);
    expect(await names(admin, { q: royal.project.reference.toLowerCase() })).toEqual(["Panoramic lift"]);
    expect(await names(admin, { q: "nothing like this" })).toEqual([]);
    // Characters that mean something in a pattern are plain text here.
    expect(await names(admin, { q: "%" })).toEqual([]);
  });

  it("is narrowed by status, by customer and by the person who manages or leads the project", async () => {
    const { admin, manager, chief, lac } = await world();
    expect(await names(admin, { status: "on_hold" })).toEqual(["Goods lift"]);
    expect(await names(admin, { status: "active" })).toEqual(["Panoramic lift", "Service lift"]);
    expect(await names(admin, { customerId: lac.customer.id })).toEqual(["Goods lift", "Service lift"]);
    expect(await names(admin, { personId: manager.user.id })).toEqual(["Panoramic lift"]);
    expect(await names(admin, { personId: chief.user.id })).toEqual(["Service lift"]);
    expect(await names(admin, { customerId: lac.customer.id, status: "active", q: "service" })).toEqual(["Service lift"]);
    expect(await names(admin, { customerId: lac.customer.id, personId: manager.user.id })).toEqual([]);
  });

  it("refuses a filter value that is not one", async () => {
    const { admin } = await world();
    await expect(listProjects(admin.ctx, { status: "finished" as never })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(listProjects(admin.ctx, { customerId: "x" })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("never shows more than the viewer may see, whatever is asked", async () => {
    const { chief, royal, lac } = await world();
    expect(await names(chief)).toEqual(["Service lift"]);
    expect(await names(chief, { q: "lift" })).toEqual(["Service lift"]);
    expect(await names(chief, { customerId: royal.customer.id })).toEqual([]);
    expect(await names(chief, { customerId: lac.customer.id })).toEqual(["Service lift"]);
  });

  it("offers as filter choices only what appears on the viewer's projects", async () => {
    const { admin, manager, chief } = await world();
    const all = await listProjectFilterOptions(admin.ctx);
    expect(all.customers.map((customer) => customer.name)).toEqual(["Lac Residence", "Royal Palace Hotel"]);
    expect(all.people.map((person) => person.id).sort()).toEqual([manager.user.id, chief.user.id].sort());

    const own = await listProjectFilterOptions(chief.ctx);
    expect(own.customers.map((customer) => customer.name)).toEqual(["Lac Residence"]);
    expect(own.people.map((person) => person.id)).toEqual([chief.user.id]);
  });
});
