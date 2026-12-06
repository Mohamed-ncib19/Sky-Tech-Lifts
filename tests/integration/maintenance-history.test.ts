import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, getPortalElevator, listPortalBuildings } from "@/modules/customers";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  assignIntervention,
  confirmAppointment,
  decideMaintenanceRequest,
  getMaintenanceRequest,
  getMyIntervention,
  listElevatorMaintenance,
  listPortalElevatorMaintenance,
  reviewReport,
  startIntervention,
  submitMaintenanceRequest,
  submitReport,
} from "@/modules/maintenance";
import { createProject, getElevator } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Maintenance history (MHI-01..05, MEX-01, Scenario G): every elevator has a
// chronological history; the administration reads all of it, the person who
// carries out a visit reads what was done before on that elevator, and a
// client reads the history of their own elevators only, without internal
// fields.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
const FINDINGS = "Worn belt; speed parameter too high.";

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
  const otherChief = await actor("project_chief");
  const x = await customerWithClient(admin, "Royal", "x@royal.example");
  const y = await customerWithClient(admin, "Lac", "y@lac.example");

  const ask = (who: typeof x, elevatorId: string, description: string) =>
    submitMaintenanceRequest(who.client.ctx, { elevatorId, preferredDate: day(7), category: "door_problem", description });
  // Approved, scheduled for today, given to a chief.
  const schedule = async (requestId: string, by = chief) => {
    await decideMaintenanceRequest(admin.ctx, { requestId, decision: "approve" });
    return confirmAppointment(admin.ctx, { requestId, date: day(0), time: "10:00", assigneeId: by.user.id });
  };
  // Carried out and validated: the request is closed.
  const complete = async (requestId: string, work: string, by = chief) => {
    const visit = await schedule(requestId, by);
    await startIntervention(by.ctx, visit.id);
    await submitReport(by.ctx, {
      interventionId: visit.id,
      workPerformed: work,
      technicalFindings: FINDINGS,
      recommendations: "Check again in six months.",
      outcome: "resolved",
      parts: [{ name: "Door operator belt", quantity: 1 }],
      endedAt: new Date(),
    });
    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });
    return visit;
  };
  const nameOf = async (who: Actor) => (await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: who.user.id } })).fullName;
  return { admin, chief, otherChief, x, y, ask, schedule, complete, nameOf };
}

describe("the history of an elevator, for the administration (MHI-01, MHI-02)", () => {
  it("lists every request of the elevator, newest first, with its visits", async () => {
    const { admin, chief, x, ask, complete, nameOf } = await world();
    const [lift, otherLift] = x.elevators;
    const first = await ask(x, lift.id, "The doors close too fast.");
    const visit = await complete(first.id, "Replaced the belt.");
    const second = await ask(x, lift.id, "Strange noise in the cabin.");
    await decideMaintenanceRequest(admin.ctx, { requestId: second.id, decision: "reject", text: "Covered by the installer's warranty." });
    const third = await ask(x, lift.id, "The light flickers.");
    await ask(x, otherLift.id, "Another elevator, not in this history.");

    const history = await listElevatorMaintenance(admin.ctx, lift.id);

    expect(history.map((row) => [row.reference, row.status])).toEqual([
      [third.reference, "pending_admin_review"],
      [second.reference, "rejected"],
      [first.reference, "closed"],
    ]);
    expect(history[2]).toMatchObject({ description: "The doors close too fast.", category: "door_problem" });
    expect(history[2].visits).toMatchObject([
      {
        reference: visit.reference,
        status: "completed",
        assigneeName: await nameOf(chief),
        workPerformed: "Replaced the belt.",
        technicalFindings: FINDINGS,
        outcome: "resolved",
      },
    ]);
    expect(history[2].visits[0].completedOn).toBeInstanceOf(Date);
    expect(history[0].visits).toEqual([]);
  });

  it("is refused to people who do not see all maintenance", async () => {
    const { chief, x } = await world();
    const finance = await actor("finance");

    for (const ctx of [chief.ctx, finance.ctx, x.client.ctx]) {
      await expect(listElevatorMaintenance(ctx, x.elevators[0].id)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });

  it("the elevator's profile opens for the administration, not for a client or an outsider", async () => {
    const { admin, otherChief, x } = await world();
    const lift = x.elevators[0];

    expect(await getElevator(admin.ctx, lift.id)).toMatchObject({
      id: lift.id,
      reference: lift.reference,
      customerName: "Royal",
      buildingName: "Royal building",
      projectName: "Royal lifts",
    });
    await expect(getElevator(otherChief.ctx, lift.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getElevator(x.client.ctx, lift.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("the history of a request (MHI-01, MHI-04, MHI-05)", () => {
  it("keeps who was assigned, by whom and until when", async () => {
    const { admin, chief, otherChief, x, ask, schedule, nameOf } = await world();
    const request = await ask(x, x.elevators[0].id, "The doors close too fast.");
    const visit = await schedule(request.id);
    await assignIntervention(admin.ctx, { interventionId: visit.id, assigneeId: otherChief.user.id });

    const detail = await getMaintenanceRequest(admin.ctx, request.id);

    expect(detail.assignments.map((row) => [row.visitReference, row.assigneeName, row.assignedByName, row.endedAt !== null])).toEqual([
      [visit.reference, await nameOf(chief), await nameOf(admin), true],
      [visit.reference, await nameOf(otherChief), await nameOf(admin), false],
    ]);
    expect(detail.assignments[0].assignedAt).toBeInstanceOf(Date);
  });

  it("every event has an actor and a time, in the order things happened", async () => {
    const { admin, x, ask, complete } = await world();
    const request = await ask(x, x.elevators[0].id, "The doors close too fast.");
    await complete(request.id, "Replaced the belt.");

    const events = (await getMaintenanceRequest(admin.ctx, request.id)).events;

    expect(events.map((event) => event.type)).toEqual([
      "request_submitted",
      "request_approved",
      "appointment_confirmed",
      "intervention_assigned",
      "intervention_started",
      "report_submitted",
      "intervention_completed",
    ]);
    for (const event of events) {
      expect(event.at).toBeInstanceOf(Date);
      expect(event.actorName).toEqual(expect.any(String));
    }
  });
});

describe("what was done before, for the person who carries out a visit (MEX-01)", () => {
  it("shows the earlier completed visits on the same elevator, not the others", async () => {
    const { chief, otherChief, x, ask, schedule, complete } = await world();
    const [lift, otherLift] = x.elevators;
    const earlier = await complete((await ask(x, lift.id, "The doors close too fast.")).id, "Replaced the belt.", otherChief);
    await complete((await ask(x, otherLift.id, "Other elevator.")).id, "Work on the other elevator.", otherChief);
    const now = await schedule((await ask(x, lift.id, "The doors are slow again.")).id);

    const mine = await getMyIntervention(chief.ctx, now.id);

    expect(mine.history).toMatchObject([
      { reference: earlier.reference, workPerformed: "Replaced the belt.", technicalFindings: FINDINGS, outcome: "resolved", category: "door_problem" },
    ]);
    expect(mine.history[0].completedOn).toBeInstanceOf(Date);
  });
});

describe("the history a client reads (MHI-03, CLP-04)", () => {
  it("covers their own elevator: every request with its status and the work done", async () => {
    const { admin, x, ask, complete } = await world();
    const lift = x.elevators[0];
    const first = await ask(x, lift.id, "The doors close too fast.");
    const visit = await complete(first.id, "Replaced the belt.");
    const second = await ask(x, lift.id, "Strange noise in the cabin.");
    await decideMaintenanceRequest(admin.ctx, { requestId: second.id, decision: "reject", text: "Covered by the installer's warranty." });

    const history = await listPortalElevatorMaintenance(x.client.ctx, lift.id);

    expect(history.map((row) => [row.reference, row.status.key])).toEqual([
      [second.reference, "rejected"],
      [first.reference, "completed"],
    ]);
    expect(history[1].visits).toMatchObject([{ reference: visit.reference, workPerformed: "Replaced the belt.", outcome: "resolved" }]);
    const json = JSON.stringify(history);
    expect(json).not.toContain(FINDINGS);
    expect(json).not.toContain("Test User");

    expect(await getPortalElevator(x.client.ctx, lift.id)).toMatchObject({ id: lift.id, reference: lift.reference, buildingName: "Royal building" });
  });

  it("another customer's elevator is not found, with or without history", async () => {
    const { x, y, ask, complete } = await world();
    const lift = x.elevators[0];
    await complete((await ask(x, lift.id, "The doors close too fast.")).id, "Replaced the belt.");

    await expect(listPortalElevatorMaintenance(y.client.ctx, lift.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getPortalElevator(y.client.ctx, lift.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(listPortalElevatorMaintenance(y.client.ctx, "not-an-id")).rejects.toBeInstanceOf(NotFoundError);
    expect(await listPortalElevatorMaintenance(y.client.ctx, y.elevators[0].id)).toEqual([]);
  });

  it("is not for employees", async () => {
    const { admin, chief, x } = await world();

    for (const ctx of [admin.ctx, chief.ctx]) {
      await expect(listPortalElevatorMaintenance(ctx, x.elevators[0].id)).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
});
