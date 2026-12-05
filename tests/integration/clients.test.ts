import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { canAccessArea } from "@/domain/areas";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { createClientUser, listClientUsers, loadAccessContext, login, resolveSession, setUserRoles } from "@/modules/identity";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, ValidationError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Client accounts (CLP-01..05): a client user belongs to one customer and sees
// that customer's buildings, all of them or only the ones chosen for them.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PASSWORD = "Client-initial-7";

async function twoCustomers() {
  const admin = await actor("admin");
  const hotel = await createCustomer(admin.ctx, { name: "Royal Palace Hotel" });
  const main = await createBuilding(admin.ctx, { customerId: hotel.id, name: "Main building" });
  const annex = await createBuilding(admin.ctx, { customerId: hotel.id, name: "Annex" });
  const mall = await createCustomer(admin.ctx, { name: "Medina Mall" });
  const mallBuilding = await createBuilding(admin.ctx, { customerId: mall.id, name: "Mall" });
  return { admin, hotel, main, annex, mall, mallBuilding };
}

const ctxOf = async (userId: string) => (await loadAccessContext(prisma, userId))!;

describe("creating client users", () => {
  it("links the account to its customer; the client may use the portal and nothing else", async () => {
    const { admin, hotel } = await twoCustomers();

    const { user } = await createClientUser(admin.ctx, {
      customerId: hotel.id,
      fullName: "Leila Mansour",
      email: "Leila@Royal.example",
      position: "Facility manager",
      access: { kind: "password", password: PASSWORD },
    });

    expect(user.email).toBe("leila@royal.example");
    const ctx = await ctxOf(user.id);
    expect(ctx.userType).toBe("client");
    expect(ctx.customerId).toBe(hotel.id);
    expect(ctx.buildingIds).toBe("all");
    expect([...ctx.permissions].sort()).toEqual(["maintenance.request.submit", "portal.access"]);
    expect(canAccessArea(ctx, "portal")).toBe(true);
    expect(canAccessArea(ctx, "admin")).toBe(false);
    expect(canAccessArea(ctx, "field")).toBe(false);
  });

  it("lets the client sign in with the initial password, which must then be changed", async () => {
    const { admin, hotel } = await twoCustomers();
    await createClientUser(admin.ctx, {
      customerId: hotel.id,
      fullName: "Leila Mansour",
      email: "leila@royal.example",
      access: { kind: "password", password: PASSWORD },
    });

    const result = await login({ identifier: "leila@royal.example", password: PASSWORD });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const session = await resolveSession(result.sessionToken);
    expect(session?.user.fullName).toBe("Leila Mansour");
    expect(session?.user.mustChangePassword).toBe(true);
  });

  it("can invite the client instead of setting a password", async () => {
    const { admin, hotel } = await twoCustomers();
    const { user, invitationToken } = await createClientUser(admin.ctx, {
      customerId: hotel.id,
      fullName: "Leila Mansour",
      email: "leila@royal.example",
      access: { kind: "invitation" },
    });
    expect(user.status).toBe("invited");
    expect(invitationToken).toEqual(expect.any(String));
  });

  it("limits a client to chosen buildings", async () => {
    const { admin, hotel, annex } = await twoCustomers();
    const { user } = await createClientUser(admin.ctx, {
      customerId: hotel.id,
      fullName: "Annex Keeper",
      email: "annex@royal.example",
      buildingIds: [annex.id],
      access: { kind: "password", password: PASSWORD },
    });
    expect((await ctxOf(user.id)).buildingIds).toEqual([annex.id]);
  });

  it("refuses a building of another customer", async () => {
    const { admin, hotel, mallBuilding } = await twoCustomers();
    await expect(
      createClientUser(admin.ctx, {
        customerId: hotel.id,
        fullName: "Wrong Building",
        email: "wrong@royal.example",
        buildingIds: [mallBuilding.id],
        access: { kind: "password", password: PASSWORD },
      }),
    ).rejects.toMatchObject({ code: "building_not_of_customer" });
    expect(await prisma.user.count({ where: { email: "wrong@royal.example" } })).toBe(0);
  });

  it("refuses an email that is already used", async () => {
    const { admin, hotel } = await twoCustomers();
    const input = { customerId: hotel.id, fullName: "Leila", email: "leila@royal.example", access: { kind: "invitation" as const } };
    await createClientUser(admin.ctx, input);
    await expect(createClientUser(admin.ctx, input)).rejects.toBeInstanceOf(ValidationError);
  });

  it("is reserved to people who manage client accounts", async () => {
    const { hotel } = await twoCustomers();
    const chief = await actor("project_chief");
    await expect(
      createClientUser(chief.ctx, { customerId: hotel.id, fullName: "X", email: "x@royal.example", access: { kind: "invitation" } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("keeps a portal account on the client role: it cannot be given an employee's role", async () => {
    const { admin, hotel } = await twoCustomers();
    const { user } = await createClientUser(admin.ctx, {
      customerId: hotel.id,
      fullName: "Leila Mansour",
      email: "leila@royal.example",
      access: { kind: "password", password: PASSWORD },
    });
    await expect(setUserRoles(admin.ctx, user.id, ["technician"])).rejects.toMatchObject({ code: "client_roles_fixed" });
    expect([...(await ctxOf(user.id)).permissions].sort()).toEqual(["maintenance.request.submit", "portal.access"]);
  });

  it("lists the client users of a customer, several if needed (CLP-03)", async () => {
    const { admin, hotel, annex, mall } = await twoCustomers();
    const make = (fullName: string, email: string, buildingIds?: string[]) =>
      createClientUser(admin.ctx, { customerId: hotel.id, fullName, email, buildingIds, access: { kind: "invitation" } });
    await make("Leila Mansour", "leila@royal.example");
    await make("Annex Keeper", "annex@royal.example", [annex.id]);

    expect(
      (await listClientUsers(admin.ctx, hotel.id)).map((client) => [client.fullName, client.email, client.status, client.buildings]),
    ).toEqual([
      ["Annex Keeper", "annex@royal.example", "invited", ["Annex"]],
      ["Leila Mansour", "leila@royal.example", "invited", "all"],
    ]);
    expect(await listClientUsers(admin.ctx, mall.id)).toEqual([]);
  });
});

describe("what a client sees (CLP-04, CLP-05)", () => {
  async function portal() {
    const base = await twoCustomers();
    const { admin, hotel, main, annex, mall, mallBuilding } = base;
    await createProject(admin.ctx, { name: "Hotel lifts", customerId: hotel.id, buildingId: main.id, elevatorCount: 2 });
    await createProject(admin.ctx, { name: "Annex lift", customerId: hotel.id, buildingId: annex.id, elevatorCount: 1 });
    await createProject(admin.ctx, { name: "Mall lifts", customerId: mall.id, buildingId: mallBuilding.id, elevatorCount: 3 });
    const client = async (customerId: string, email: string, buildingIds?: string[]) => {
      const { user } = await createClientUser(admin.ctx, {
        customerId,
        fullName: email,
        email,
        buildingIds,
        access: { kind: "password", password: PASSWORD },
      });
      return ctxOf(user.id);
    };
    return { ...base, client };
  }

  it("shows a client the buildings and elevators of their own customer only", async () => {
    const { client, hotel, mall } = await portal();
    const hotelBuildings = await listPortalBuildings(await client(hotel.id, "leila@royal.example"));
    expect(hotelBuildings.map((b) => [b.name, b.elevators.length])).toEqual([
      ["Annex", 1],
      ["Main building", 2],
    ]);
    const mallBuildings = await listPortalBuildings(await client(mall.id, "sami@mall.example"));
    expect(mallBuildings.map((b) => [b.name, b.elevators.length])).toEqual([["Mall", 3]]);
  });

  it("shows a restricted client only the buildings chosen for them", async () => {
    const { client, hotel, annex } = await portal();
    const buildings = await listPortalBuildings(await client(hotel.id, "annex@royal.example", [annex.id]));
    expect(buildings.map((b) => b.name)).toEqual(["Annex"]);
  });

  it("is closed to internal users: the portal answers clients only", async () => {
    const { admin } = await portal();
    await expect(listPortalBuildings(admin.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
