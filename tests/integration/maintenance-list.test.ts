import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  confirmAppointment,
  decideMaintenanceRequest,
  listMaintenanceFilterOptions,
  listMaintenanceRequests,
  reviewReport,
  startIntervention,
  submitMaintenanceRequest,
  submitReport,
} from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The filters of the central request list (MRQ-02): by where the request
// stands, by client, building, person and submission date.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

type Actor = Awaited<ReturnType<typeof actor>>;

async function customerWithClient(admin: Actor, name: string, email: string) {
  const customer = await createCustomer(admin.ctx, { name });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: `${name} building` });
  await createProject(admin.ctx, { name: `${name} lifts`, customerId: customer.id, buildingId: building.id, elevatorCount: 1 });
  const { user } = await createClientUser(admin.ctx, {
    customerId: customer.id,
    fullName: `${name} contact`,
    email,
    access: { kind: "password", password: "Client-initial-7" },
  });
  const ctx = (await loadAccessContext(prisma, user.id))!;
  const elevatorId = (await listPortalBuildings(ctx))[0].elevators[0].id;
  const ask = (description: string) => submitMaintenanceRequest(ctx, { elevatorId, preferredDate: day(7), category: "door_problem", description });
  return { customer, building, ask };
}

// Six requests, one in each place a request can stand.
async function world() {
  const admin = await actor("admin");
  const chiefA = await actor("project_chief");
  const chiefB = await actor("project_chief");
  const x = await customerWithClient(admin, "Royal", "x@royal.example");
  const y = await customerWithClient(admin, "Lac", "y@lac.example");
  const approve = (requestId: string) => decideMaintenanceRequest(admin.ctx, { requestId, decision: "approve" });

  const pending = await x.ask("Pending.");
  const rejected = await x.ask("Rejected.");
  await decideMaintenanceRequest(admin.ctx, { requestId: rejected.id, decision: "reject", text: "Not covered." });
  const approved = await x.ask("Approved, no appointment.");
  await approve(approved.id);
  const scheduled = await y.ask("Scheduled, nobody yet.");
  await approve(scheduled.id);
  await confirmAppointment(admin.ctx, { requestId: scheduled.id, date: day(3) });
  const assigned = await y.ask("Assigned.");
  await approve(assigned.id);
  await confirmAppointment(admin.ctx, { requestId: assigned.id, date: day(3), assigneeId: chiefA.user.id });
  const completed = await x.ask("Completed.");
  await approve(completed.id);
  const visit = await confirmAppointment(admin.ctx, { requestId: completed.id, date: day(0), assigneeId: chiefB.user.id });
  await startIntervention(chiefB.ctx, visit.id);
  await submitReport(chiefB.ctx, { interventionId: visit.id, workPerformed: "Done.", outcome: "resolved", endedAt: new Date() });
  await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });

  const refs = async (filter: Parameters<typeof listMaintenanceRequests>[1]) =>
    (await listMaintenanceRequests(admin.ctx, filter)).map((row) => row.reference).sort();
  return { admin, chiefA, chiefB, x, y, pending, rejected, approved, scheduled, assigned, completed, refs };
}

describe("filters of the request list (MRQ-02)", () => {
  it("by where the request stands", async () => {
    const { pending, rejected, approved, scheduled, assigned, completed, refs } = await world();

    expect(await refs({ state: "pending" })).toEqual([pending.reference]);
    expect(await refs({ state: "approved" })).toEqual([approved.reference]);
    expect(await refs({ state: "rejected" })).toEqual([rejected.reference]);
    expect(await refs({ state: "scheduled" })).toEqual([scheduled.reference]);
    expect(await refs({ state: "assigned" })).toEqual([assigned.reference]);
    expect(await refs({ state: "completed" })).toEqual([completed.reference]);
    expect(await refs({})).toHaveLength(6);
  });

  it("by client, building and the person who carries out the visit", async () => {
    const { chiefA, chiefB, x, y, pending, rejected, approved, scheduled, assigned, completed, refs } = await world();

    expect(await refs({ customerId: x.customer.id })).toEqual([pending, rejected, approved, completed].map((r) => r.reference).sort());
    expect(await refs({ buildingId: y.building.id })).toEqual([scheduled, assigned].map((r) => r.reference).sort());
    expect(await refs({ assigneeId: chiefA.user.id })).toEqual([assigned.reference]);
    expect(await refs({ assigneeId: chiefB.user.id })).toEqual([completed.reference]);
    expect(await refs({ customerId: x.customer.id, state: "completed" })).toEqual([completed.reference]);
    expect(await refs({ customerId: y.customer.id, state: "completed" })).toEqual([]);
  });

  it("by the day the request was sent", async () => {
    const { refs } = await world();

    expect(await refs({ from: day(0), to: day(0) })).toHaveLength(6);
    expect(await refs({ from: day(1) })).toEqual([]);
    expect(await refs({ to: day(-1) })).toEqual([]);
  });

  it("offers the clients, buildings and people that appear in requests", async () => {
    const { admin, chiefA, chiefB, x, y } = await world();

    const options = await listMaintenanceFilterOptions(admin.ctx);

    expect(options.customers.map((entry) => entry.name)).toEqual(["Lac", "Royal"]);
    expect(options.buildings.map((entry) => entry.id).sort()).toEqual([x.building.id, y.building.id].sort());
    expect(options.people.map((entry) => entry.id).sort()).toEqual([chiefA.user.id, chiefB.user.id].sort());
  });

  it("is for the administration only", async () => {
    const { chiefA } = await world();

    await expect(listMaintenanceRequests(chiefA.ctx, { state: "pending" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listMaintenanceFilterOptions(chiefA.ctx)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
