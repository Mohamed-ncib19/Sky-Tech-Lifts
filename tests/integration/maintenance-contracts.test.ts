import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  createContract,
  endContract,
  getContract,
  getMaintenanceRequest,
  getMyIntervention,
  getPortalRequest,
  listContracts,
  listElevatorContracts,
  listPortalRequests,
  planInspection,
  reviewReport,
  startIntervention,
  submitMaintenanceRequest,
  submitReport,
} from "@/modules/maintenance";
import { listNotifications } from "@/modules/notifications";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Maintenance contracts and the inspections planned under them (Module H,
// MNT-01; MRQ-03 "related maintenance contracts"). A contract names a customer,
// the elevators it covers and its dates. An inspection planned by the company
// is an ordinary maintenance visit that needs no request from the client.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
const year = new Date().getUTCFullYear();

type Actor = Awaited<ReturnType<typeof actor>>;

async function customerWithClient(admin: Actor, name: string, email: string) {
  const customer = await createCustomer(admin.ctx, { name });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: `${name} building` });
  await createProject(admin.ctx, { name: `${name} lifts`, customerId: customer.id, buildingId: building.id, elevatorCount: 2 });
  const { user } = await createClientUser(admin.ctx, {
    customerId: customer.id,
    fullName: `${name} contact`,
    email,
    access: { kind: "password", password: "Client-initial-7" },
  });
  const client = { id: user.id, ctx: (await loadAccessContext(prisma, user.id))! };
  const elevators = (await listPortalBuildings(client.ctx))[0].elevators;
  return { customer, building, client, elevators };
}

async function world() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const x = await customerWithClient(admin, "Royal", "x@royal.example");
  const y = await customerWithClient(admin, "Lac", "y@lac.example");
  const contractFor = (who: typeof x, elevatorIds = [who.elevators[0].id], dates: { startDate?: Date; endDate?: Date } = {}) =>
    createContract(admin.ctx, {
      customerId: who.customer.id,
      elevatorIds,
      startDate: dates.startDate ?? day(-30),
      endDate: dates.endDate ?? day(335),
      terms: "Two inspections a year. Breakdowns answered within 24 hours.",
    });
  return { admin, chief, x, y, contractFor };
}

describe("a maintenance contract", () => {
  it("is created with a reference, its customer, the elevators it covers and its dates", async () => {
    const { admin, x, contractFor } = await world();

    const contract = await contractFor(x, x.elevators.map((lift) => lift.id));

    expect(contract.reference).toBe(`MC-${year}-0001`);
    const detail = await getContract(admin.ctx, contract.id);
    expect(detail).toMatchObject({
      reference: contract.reference,
      customerId: x.customer.id,
      customerName: "Royal",
      state: "active",
      terms: "Two inspections a year. Breakdowns answered within 24 hours.",
      endedAt: null,
    });
    expect(detail.startDate).toEqual(day(-30));
    expect(detail.endDate).toEqual(day(335));
    expect(detail.elevators.map((lift) => lift.id).sort()).toEqual(x.elevators.map((lift) => lift.id).sort());
    expect(detail.elevators[0]).toMatchObject({ buildingName: "Royal building" });
    expect(detail.inspections).toEqual([]);
  });

  it("is listed with its customer, its state and how many elevators it covers", async () => {
    const { admin, x, y, contractFor } = await world();
    const active = await contractFor(x, x.elevators.map((lift) => lift.id));
    const upcoming = await contractFor(y, undefined, { startDate: day(10), endDate: day(375) });
    const expired = await contractFor(y, undefined, { startDate: day(-400), endDate: day(-35) });

    const list = await listContracts(admin.ctx);

    expect(list.map((row) => [row.reference, row.customerName, row.state, row.elevatorCount])).toEqual([
      [expired.reference, "Lac", "expired", 1],
      [upcoming.reference, "Lac", "upcoming", 1],
      [active.reference, "Royal", "active", 2],
    ]);
  });

  it("needs at least one elevator, all of them the customer's, and a last day not before the first", async () => {
    const { admin, x, y } = await world();
    const base = { customerId: x.customer.id, startDate: day(0), endDate: day(365) };

    await expect(createContract(admin.ctx, { ...base, elevatorIds: [] })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(createContract(admin.ctx, { ...base, elevatorIds: [x.elevators[0].id, y.elevators[0].id] })).rejects.toMatchObject({
      code: "elevator_not_of_customer",
    });
    await expect(createContract(admin.ctx, { ...base, elevatorIds: [x.elevators[0].id], endDate: day(-1) })).rejects.toMatchObject({
      code: "end_before_start",
    });
    expect(await listContracts(admin.ctx)).toEqual([]);
  });

  it("can have no last day", async () => {
    const { admin, x } = await world();

    const contract = await createContract(admin.ctx, { customerId: x.customer.id, elevatorIds: [x.elevators[0].id], startDate: day(-5) });

    expect(await getContract(admin.ctx, contract.id)).toMatchObject({ endDate: null, state: "active", terms: null });
  });

  it("is ended early only with a reason, once, and stays on record", async () => {
    const { admin, x, contractFor } = await world();
    const contract = await contractFor(x);

    await expect(endContract(admin.ctx, { contractId: contract.id, reason: "  " })).rejects.toMatchObject({ code: "invalid_input" });
    await endContract(admin.ctx, { contractId: contract.id, reason: "The building was sold." });

    const detail = await getContract(admin.ctx, contract.id);
    expect(detail).toMatchObject({ state: "ended", endReason: "The building was sold." });
    expect(detail.endedAt).toBeInstanceOf(Date);
    await expect(endContract(admin.ctx, { contractId: contract.id, reason: "Again." })).rejects.toMatchObject({ code: "contract_ended" });
  });

  it("is for the administration only", async () => {
    const { admin, chief, x, contractFor } = await world();
    const finance = await actor("finance");
    const contract = await contractFor(x);
    const input = { customerId: x.customer.id, elevatorIds: [x.elevators[0].id], startDate: day(0) };

    for (const ctx of [chief.ctx, finance.ctx, x.client.ctx]) {
      await expect(createContract(ctx, input)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(listContracts(ctx)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getContract(ctx, contract.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(endContract(ctx, { contractId: contract.id, reason: "No." })).rejects.toBeInstanceOf(ForbiddenError);
    }
    await expect(getContract(admin.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
    await expect(getContract(admin.ctx, "not-an-id")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("shows on the requests of the elevators it covers, and on the elevator (MRQ-03)", async () => {
    const { admin, x, contractFor } = await world();
    const [covered, other] = x.elevators;
    const contract = await contractFor(x, [covered.id]);
    const ask = (elevatorId: string) =>
      submitMaintenanceRequest(x.client.ctx, { elevatorId, preferredDate: day(7), category: "door_problem", description: "The doors close too fast." });
    const onCovered = await ask(covered.id);
    const onOther = await ask(other.id);

    expect((await getMaintenanceRequest(admin.ctx, onCovered.id)).contracts).toMatchObject([{ id: contract.id, reference: contract.reference, state: "active" }]);
    expect((await getMaintenanceRequest(admin.ctx, onOther.id)).contracts).toEqual([]);
    expect(await listElevatorContracts(admin.ctx, covered.id)).toMatchObject([{ reference: contract.reference, state: "active" }]);
    expect(await listElevatorContracts(admin.ctx, other.id)).toEqual([]);
    await expect(listElevatorContracts(x.client.ctx, covered.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("database guards on contracts", () => {
  it("refuses an elevator of another customer, whatever the application does", async () => {
    const { x, y, contractFor } = await world();
    const contract = await contractFor(x);

    await expect(prisma.maintenanceContractElevator.create({ data: { contractId: contract.id, elevatorId: y.elevators[0].id } })).rejects.toThrow();
  });

  it("never deletes a contract, and refuses a last day before the first", async () => {
    const { x, contractFor } = await world();
    const contract = await contractFor(x);

    await expect(prisma.maintenanceContract.delete({ where: { id: contract.id } })).rejects.toThrow();
    await expect(prisma.maintenanceContract.update({ where: { id: contract.id }, data: { endDate: day(-60) } })).rejects.toThrow();
    await expect(prisma.maintenanceContract.update({ where: { id: contract.id }, data: { endedAt: new Date() } })).rejects.toThrow();
  });
});

describe("an inspection planned under a contract", () => {
  it("creates an approved request of the company with its appointment, linked to the contract", async () => {
    const { admin, chief, x, contractFor } = await world();
    const contract = await contractFor(x);

    const planned = await planInspection(admin.ctx, {
      contractId: contract.id,
      elevatorId: x.elevators[0].id,
      date: day(14),
      time: "09:30",
      category: "inspection",
      instructions: "Half-yearly inspection.",
      assigneeId: chief.user.id,
    });

    expect(planned.requestReference).toBe(`MR-${year}-0001`);
    expect(planned.visitReference).toBe(`INT-${year}-0001`);
    const request = await getMaintenanceRequest(admin.ctx, planned.requestId);
    expect(request).toMatchObject({
      status: "approved",
      source: "contract",
      category: "inspection",
      description: "Half-yearly inspection.",
      customerName: "Royal",
    });
    expect(request.visit).toMatchObject({ reference: planned.visitReference, status: "assigned" });
    expect(request.contracts).toMatchObject([{ reference: contract.reference }]);
    expect(request.events.map((event) => event.type)).toEqual(["inspection_planned", "appointment_confirmed", "intervention_assigned"]);

    const detail = await getContract(admin.ctx, contract.id);
    expect(detail.inspections).toMatchObject([
      { requestId: planned.requestId, reference: planned.requestReference, visitReference: planned.visitReference, visitStatus: "assigned", category: "inspection" },
    ]);
    expect(detail.inspections[0].scheduledDate).toEqual(day(14));
  });

  it("uses a default description when no instructions are given, and can stay unassigned", async () => {
    const { admin, x, contractFor } = await world();
    const contract = await contractFor(x);

    const planned = await planInspection(admin.ctx, { contractId: contract.id, elevatorId: x.elevators[0].id, date: day(3), category: "preventive_maintenance" });

    const request = await getMaintenanceRequest(admin.ctx, planned.requestId);
    expect(request.description).toBe(`Preventive maintenance planned under contract ${contract.reference}.`);
    expect(request.visit).toMatchObject({ status: "scheduled" });
  });

  it("tells the customer's portal users, who then see it among their requests", async () => {
    const { admin, x, y, contractFor } = await world();
    const contract = await contractFor(x);

    const planned = await planInspection(admin.ctx, { contractId: contract.id, elevatorId: x.elevators[0].id, date: day(14), time: "09:30", category: "inspection" });

    const told = await listNotifications(x.client.ctx);
    expect(told.map((entry) => [entry.type, entry.linkPath])).toEqual([["maintenance_request.inspection_planned", `/portal/requests/${planned.requestId}`]]);
    expect(told[0].title).toBe(`Inspection planned: ${planned.requestReference}`);
    expect((await listNotifications(y.client.ctx)).length).toBe(0);
    expect((await listNotifications(admin.ctx)).filter((entry) => entry.linkPath?.startsWith("/portal"))).toEqual([]);

    const mine = await listPortalRequests(x.client.ctx);
    expect(mine.map((row) => row.reference)).toEqual([planned.requestReference]);
    const shown = await getPortalRequest(x.client.ctx, planned.requestId);
    expect(shown.appointment).toMatchObject({ time: "09:30" });
    expect(shown.plannedByCompany).toBe(true);
    await expect(getPortalRequest(y.client.ctx, planned.requestId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("is refused for an elevator outside the contract, outside its dates, in the past, or once it was ended", async () => {
    const { admin, x, contractFor } = await world();
    const [covered, other] = x.elevators;
    const contract = await contractFor(x, [covered.id], { startDate: day(-30), endDate: day(30) });
    const plan = (change: Partial<Parameters<typeof planInspection>[1]>) =>
      planInspection(admin.ctx, { contractId: contract.id, elevatorId: covered.id, date: day(7), category: "inspection", ...change });

    await expect(plan({ elevatorId: other.id })).rejects.toMatchObject({ code: "elevator_not_in_contract" });
    await expect(plan({ date: day(31) })).rejects.toMatchObject({ code: "outside_contract" });
    await expect(plan({ date: day(-1) })).rejects.toMatchObject({ code: "appointment_past" });
    await endContract(admin.ctx, { contractId: contract.id, reason: "Sold." });
    await expect(plan({})).rejects.toMatchObject({ code: "contract_ended" });
    expect((await getContract(admin.ctx, contract.id)).inspections).toEqual([]);
  });

  it("is planned by people who set appointments only", async () => {
    const { chief, x, contractFor } = await world();
    const contract = await contractFor(x);
    const input = { contractId: contract.id, elevatorId: x.elevators[0].id, date: day(7), category: "inspection" as const };

    for (const ctx of [chief.ctx, x.client.ctx]) {
      await expect(planInspection(ctx, input)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it("is carried out, reported and validated like any visit; the customer's portal users are told the result", async () => {
    const { admin, chief, x, contractFor } = await world();
    const contract = await contractFor(x);
    const planned = await planInspection(admin.ctx, {
      contractId: contract.id,
      elevatorId: x.elevators[0].id,
      date: day(0),
      category: "inspection",
      assigneeId: chief.user.id,
    });

    expect((await getMyIntervention(chief.ctx, planned.visitId)).description).toBe(`Elevator inspection planned under contract ${contract.reference}.`);
    await startIntervention(chief.ctx, planned.visitId);
    await submitReport(chief.ctx, { interventionId: planned.visitId, workPerformed: "Inspected. All in order.", outcome: "resolved", endedAt: new Date() });
    await reviewReport(admin.ctx, { interventionId: planned.visitId, decision: "approve" });

    expect((await getMaintenanceRequest(admin.ctx, planned.requestId)).status).toBe("closed");
    expect((await listNotifications(x.client.ctx)).map((entry) => entry.type)).toContain("maintenance_request.completed");
    expect((await getContract(admin.ctx, contract.id)).inspections).toMatchObject([{ visitStatus: "completed" }]);
    expect((await getPortalRequest(x.client.ctx, planned.requestId)).visits).toMatchObject([{ workPerformed: "Inspected. All in order." }]);
  });
});
