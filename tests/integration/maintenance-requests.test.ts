import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { getAttention } from "@/modules/dashboard";
import { openFile } from "@/modules/files";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  getMaintenanceRequest,
  getPortalOverview,
  getPortalRequest,
  listMaintenanceRequests,
  listPortalRequests,
  submitMaintenanceRequest,
} from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Maintenance requests from the client portal (CLP-08..13, Scenario D) and
// what the administration sees of them (MRQ-01, NTF-02).

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const YEAR = new Date().getFullYear();
const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

async function world() {
  const admin = await actor("admin");
  const hotel = await createCustomer(admin.ctx, { name: "Royal Palace Hotel" });
  const main = await createBuilding(admin.ctx, { customerId: hotel.id, name: "Main building" });
  const annex = await createBuilding(admin.ctx, { customerId: hotel.id, name: "Annex" });
  const mall = await createCustomer(admin.ctx, { name: "Medina Mall" });
  const mallBuilding = await createBuilding(admin.ctx, { customerId: mall.id, name: "Mall" });
  await createProject(admin.ctx, { name: "Hotel lifts", customerId: hotel.id, buildingId: main.id, elevatorCount: 2 });
  await createProject(admin.ctx, { name: "Annex lift", customerId: hotel.id, buildingId: annex.id, elevatorCount: 1 });
  await createProject(admin.ctx, { name: "Mall lifts", customerId: mall.id, buildingId: mallBuilding.id, elevatorCount: 1 });

  const client = async (customerId: string, fullName: string, email: string, buildingIds?: string[]) => {
    const { user } = await createClientUser(admin.ctx, {
      customerId,
      fullName,
      email,
      buildingIds,
      access: { kind: "password", password: "Client-initial-7" },
    });
    return { id: user.id, ctx: (await loadAccessContext(prisma, user.id))! };
  };
  const leila = await client(hotel.id, "Leila Mansour", "leila@royal.example");
  const keeper = await client(hotel.id, "Annex Keeper", "annex@royal.example", [annex.id]);
  const sami = await client(mall.id, "Sami Mall", "sami@mall.example");

  const elevatorIn = async (ctx: typeof leila.ctx, building: string) =>
    (await listPortalBuildings(ctx)).find((b) => b.name === building)!.elevators[0];
  const mainElevator = await elevatorIn(leila.ctx, "Main building");
  const annexElevator = await elevatorIn(leila.ctx, "Annex");
  const mallElevator = await elevatorIn(sami.ctx, "Mall");

  const ask = (ctx: typeof leila.ctx, elevatorId: string, extra: Partial<Parameters<typeof submitMaintenanceRequest>[1]> = {}) =>
    submitMaintenanceRequest(ctx, {
      elevatorId,
      preferredDate: day(7),
      category: "door_problem",
      urgency: "high",
      description: "The doors close too fast on the ground floor.",
      ...extra,
    });
  return { admin, hotel, main, annex, mall, leila, keeper, sami, mainElevator, annexElevator, mallElevator, ask };
}

describe("submitting a request", () => {
  it("creates it with a reference, as pending admin review, keeping what was asked", async () => {
    const { leila, mainElevator, ask, hotel, main } = await world();

    const created = await ask(leila.ctx, mainElevator.id, { preferredTime: "09:30" });

    expect(created.reference).toBe(`MR-${YEAR}-0001`);
    expect(created.preferredDate).toEqual(day(7));
    const row = await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: created.id }, include: { events: true } });
    expect(row).toMatchObject({
      status: "pending_admin_review",
      source: "client",
      customerId: hotel.id,
      buildingId: main.id,
      elevatorId: mainElevator.id,
      submittedById: leila.id,
      category: "door_problem",
      urgency: "high",
      description: "The doors close too fast on the ground floor.",
    });
    expect(row.preferredTime?.toISOString().slice(11, 16)).toBe("09:30");
    expect(row.events.map((event) => [event.eventType, event.clientVisible, event.actorId])).toEqual([
      ["request_submitted", true, leila.id],
    ]);
  });

  it("tells the people who review requests, not the client (NTF-02)", async () => {
    const { admin, leila, mainElevator, ask } = await world();
    const chief = await actor("project_chief");

    const created = await ask(leila.ctx, mainElevator.id);

    const notifications = await prisma.notification.findMany({ where: { type: "maintenance_request.submitted" } });
    expect(notifications.map((n) => [n.recipientId, n.title, n.linkPath])).toEqual([
      [admin.user.id, `New maintenance request: ${created.reference}`, `/admin/maintenance/${created.id}`],
    ]);
    expect(notifications[0].body).toContain("Royal Palace Hotel");
    expect(await prisma.notification.count({ where: { recipientId: { in: [chief.user.id, leila.id] } } })).toBe(0);
  });

  it("keeps the photos; they open for the client and the administration, not for another customer", async () => {
    const { admin, leila, sami, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id, { attachments: [{ name: "door.png", bytes: PNG }] });

    const detail = await getPortalRequest(leila.ctx, created.id);
    expect(detail.attachments.map((file) => file.name)).toEqual(["door.png"]);
    const fileId = detail.attachments[0].fileId;
    await expect(openFile(leila.ctx, fileId)).resolves.toBeTruthy();
    await expect(openFile(admin.ctx, fileId)).resolves.toBeTruthy();
    await expect(openFile(sami.ctx, fileId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses an elevator of another customer, without saying it exists", async () => {
    const { leila, mallElevator, ask } = await world();
    await expect(ask(leila.ctx, mallElevator.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await prisma.maintenanceRequest.count()).toBe(0);
  });

  it("refuses an elevator in a building the client is not authorized for", async () => {
    const { keeper, mainElevator, annexElevator, ask } = await world();
    await expect(ask(keeper.ctx, mainElevator.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ask(keeper.ctx, annexElevator.id)).resolves.toMatchObject({ reference: `MR-${YEAR}-0001` });
  });

  it("refuses a preferred date in the past, an empty description and an unknown category", async () => {
    const { leila, mainElevator, ask } = await world();
    await expect(ask(leila.ctx, mainElevator.id, { preferredDate: day(-1) })).rejects.toMatchObject({ code: "preferred_date_past" });
    await expect(ask(leila.ctx, mainElevator.id, { description: "   " })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(ask(leila.ctx, mainElevator.id, { category: "repaint" as never })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(ask(leila.ctx, mainElevator.id, { preferredTime: "25:00" })).rejects.toMatchObject({ code: "invalid_input" });
    expect(await prisma.maintenanceRequest.count()).toBe(0);
  });

  it("is for client accounts: an employee cannot submit through the portal", async () => {
    const { admin, mainElevator, ask } = await world();
    await expect(ask(admin.ctx, mainElevator.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("what the client follows (CLP-12, CLP-13)", () => {
  it("lists the requests of their customer, newest first, as pending review and with no appointment", async () => {
    const { leila, mainElevator, annexElevator, ask } = await world();
    const first = await ask(leila.ctx, mainElevator.id);
    const second = await ask(leila.ctx, annexElevator.id, { category: "inspection", urgency: "low" });

    const list = await listPortalRequests(leila.ctx);
    expect(list.map((r) => [r.reference, r.buildingName, r.elevatorReference, r.category, r.status.label, r.appointment])).toEqual([
      [second.reference, "Annex", annexElevator.reference, "inspection", "Pending review", null],
      [first.reference, "Main building", mainElevator.reference, "door_problem", "Pending review", null],
    ]);
    expect(list[0].preferredDate).toEqual(day(7));
  });

  it("shows a restricted client only the requests of their buildings, and another customer nothing", async () => {
    const { leila, keeper, sami, mainElevator, annexElevator, ask } = await world();
    const onMain = await ask(leila.ctx, mainElevator.id);
    const onAnnex = await ask(leila.ctx, annexElevator.id);

    expect((await listPortalRequests(keeper.ctx)).map((r) => r.reference)).toEqual([onAnnex.reference]);
    expect(await listPortalRequests(sami.ctx)).toEqual([]);
    await expect(getPortalRequest(keeper.ctx, onMain.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getPortalRequest(sami.ctx, onMain.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("gives the detail of one request with what was asked and what happened", async () => {
    const { leila, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id, { preferredTime: "14:00" });

    const detail = await getPortalRequest(leila.ctx, created.id);
    expect(detail).toMatchObject({
      reference: created.reference,
      buildingName: "Main building",
      elevatorReference: mainElevator.reference,
      category: "door_problem",
      urgency: "high",
      description: "The doors close too fast on the ground floor.",
      preferredTime: "14:00",
      status: { key: "pending_review", label: "Pending review" },
      appointment: null,
      submittedByName: "Leila Mansour",
    });
    expect(detail.events.map((event) => event.type)).toEqual(["request_submitted"]);
  });

  it("counts for the portal home what exists today", async () => {
    const { leila, mainElevator, ask } = await world();
    await ask(leila.ctx, mainElevator.id);
    expect(await getPortalOverview(leila.ctx)).toMatchObject({
      buildings: 2,
      elevators: 3,
      installedElevators: 0,
      pendingRequests: 1,
      activeRequests: 1,
    });
  });
});

describe("what the administration sees (MRQ-01)", () => {
  it("lists every request with its client, place, category, dates and status", async () => {
    const { admin, leila, sami, mainElevator, mallElevator, ask } = await world();
    const hotelRequest = await ask(leila.ctx, mainElevator.id);
    const mallRequest = await ask(sami.ctx, mallElevator.id, { urgency: "emergency", category: "malfunction" });

    const list = await listMaintenanceRequests(admin.ctx);
    expect(list.map((r) => [r.reference, r.customerName, r.buildingName, r.category, r.urgency, r.status])).toEqual([
      [mallRequest.reference, "Medina Mall", "Mall", "malfunction", "emergency", "pending_admin_review"],
      [hotelRequest.reference, "Royal Palace Hotel", "Main building", "door_problem", "high", "pending_admin_review"],
    ]);

    const detail = await getMaintenanceRequest(admin.ctx, hotelRequest.id);
    expect(detail).toMatchObject({ reference: hotelRequest.reference, submittedByName: "Leila Mansour", customerName: "Royal Palace Hotel" });
  });

  it("is closed to people who neither review nor follow maintenance", async () => {
    const { leila, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id);
    const finance = await actor("finance");
    await expect(listMaintenanceRequests(finance.ctx)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getMaintenanceRequest(finance.ctx, created.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listMaintenanceRequests(leila.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("puts a pending request on the dashboard of those who review, most urgent first", async () => {
    const { admin, leila, sami, mainElevator, mallElevator, ask } = await world();
    const normal = await ask(leila.ctx, mainElevator.id, { urgency: "normal" });
    const emergency = await ask(sami.ctx, mallElevator.id, { urgency: "emergency" });

    const items = (await getAttention(admin.ctx)).filter((item) => item.kind === "maintenance_request");
    expect(items.map((item) => [item.title, item.href])).toEqual([
      [`Review maintenance request: ${emergency.reference}`, `/admin/maintenance/${emergency.id}`],
      [`Review maintenance request: ${normal.reference}`, `/admin/maintenance/${normal.id}`],
    ]);
    expect(items[0].detail).toContain("Emergency");
    expect(items[0].detail).toContain("Medina Mall");
  });
});

describe("database guards", () => {
  it("never lets the preferred date change: it is what the client asked for (CLP-10, MRQ-11)", async () => {
    const { leila, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id);
    await expect(
      prisma.$executeRaw`UPDATE maintenance_requests SET preferred_date = preferred_date + 1 WHERE id = ${created.id}::uuid`,
    ).rejects.toThrow(/what was asked cannot be changed/);
  });

  it("refuses a rejection without its reason", async () => {
    const { leila, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id);
    await expect(
      prisma.$executeRaw`UPDATE maintenance_requests SET status = 'rejected' WHERE id = ${created.id}::uuid`,
    ).rejects.toThrow(/maintenance_requests_rejection_reason_check/);
  });

  it("keeps the event stream append-only", async () => {
    const { leila, mainElevator, ask } = await world();
    const created = await ask(leila.ctx, mainElevator.id);
    await expect(
      prisma.$executeRaw`UPDATE maintenance_events SET event_type = 'x' WHERE request_id = ${created.id}::uuid`,
    ).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM maintenance_events WHERE request_id = ${created.id}::uuid`).rejects.toThrow();
  });

  it("refuses an elevator that is not in the named building", async () => {
    const { leila, mainElevator, annex, hotel } = await world();
    await expect(
      prisma.maintenanceRequest.create({
        data: {
          reference: "MR-TEST-1",
          customerId: hotel.id,
          buildingId: annex.id,
          elevatorId: mainElevator.id,
          submittedById: leila.id,
          category: "other",
          description: "x",
          preferredDate: day(1),
        },
      }),
    ).rejects.toThrow();
  });
});
