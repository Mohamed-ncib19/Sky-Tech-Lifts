import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { getAttention } from "@/modules/dashboard";
import { openFile } from "@/modules/files";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  assignIntervention,
  confirmAppointment,
  decideMaintenanceRequest,
  getMaintenanceRequest,
  getMyIntervention,
  getPortalRequest,
  listMaintenanceAssignees,
  listMyInterventions,
  listPortalRequests,
  rescheduleIntervention,
  submitMaintenanceRequest,
} from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The appointment and who carries out the visit (MRQ-07..09, MRQ-11..13,
// Scenario E): the confirmed date is a fact of its own, the preferred date
// never changes, and every change of date stays on record.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const YEAR = new Date().getFullYear();
const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
const shown = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(date);

async function world() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const otherChief = await actor("project_chief");
  const customer = await createCustomer(admin.ctx, { name: "Royal Palace Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main building" });
  await createProject(admin.ctx, { name: "Hotel lifts", customerId: customer.id, buildingId: building.id, elevatorCount: 1 });
  const { user } = await createClientUser(admin.ctx, {
    customerId: customer.id,
    fullName: "Leila Mansour",
    email: "leila@royal.example",
    access: { kind: "password", password: "Client-initial-7" },
  });
  const client = { id: user.id, ctx: (await loadAccessContext(prisma, user.id))! };
  const elevator = (await listPortalBuildings(client.ctx))[0].elevators[0];
  const request = await submitMaintenanceRequest(client.ctx, {
    elevatorId: elevator.id,
    preferredDate: day(7),
    category: "door_problem",
    urgency: "high",
    description: "The doors close too fast.",
    attachments: [{ name: "door.png", bytes: PNG }],
  });
  const approve = () => decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });
  const confirm = (extra: Partial<Parameters<typeof confirmAppointment>[1]> = {}) =>
    confirmAppointment(admin.ctx, { requestId: request.id, date: day(9), time: "10:00", ...extra });
  const told = (recipientId: string, type: string) =>
    prisma.notification.findMany({ where: { recipientId, type }, select: { title: true, body: true, linkPath: true } });
  const preferred = async () => (await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: request.id } })).preferredDate;
  return { admin, chief, otherChief, client, elevator, request, approve, confirm, told, preferred };
}

describe("confirming the appointment (MRQ-08, MRQ-11)", () => {
  it("creates the visit with its own date; the preferred date stays as asked", async () => {
    const { client, request, approve, confirm, told, preferred } = await world();
    await approve();

    const visit = await confirm({ instructions: "Bring the door operator kit.", priority: "high" });

    expect(visit).toMatchObject({ reference: `INT-${YEAR}-0001`, status: "scheduled" });
    expect(await preferred()).toEqual(day(7));

    const detail = await getPortalRequest(client.ctx, request.id);
    expect(detail.status).toEqual({ key: "appointment_confirmed", label: "Appointment confirmed" });
    expect(detail.appointment).toEqual({ date: day(9), time: "10:00" });
    expect(detail.preferredDate).toEqual(day(7));
    expect(detail.events.map((event) => event.type)).toEqual(["request_submitted", "request_approved", "appointment_confirmed"]);
    expect((await listPortalRequests(client.ctx))[0].appointment).toEqual({ date: day(9), time: "10:00" });

    expect(await told(client.id, "maintenance_request.appointment_confirmed")).toEqual([
      {
        title: `Appointment confirmed: ${request.reference}`,
        body: `${shown(day(9))} at 10:00.`,
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
  });

  it("shows the administration both dates and the schedule history", async () => {
    const { admin, request, approve, confirm } = await world();
    await approve();
    await confirm({ instructions: "Bring the door operator kit.", priority: "high" });

    const detail = await getMaintenanceRequest(admin.ctx, request.id);
    expect(detail.preferredDate).toEqual(day(7));
    expect(detail.visit).toMatchObject({
      reference: `INT-${YEAR}-0001`,
      status: "scheduled",
      scheduledDate: day(9),
      scheduledTime: "10:00",
      instructions: "Bring the door operator kit.",
      priority: "high",
      assigneeName: null,
    });
    expect(detail.schedule.map((change) => [change.type, change.previousDate, change.newDate, change.reason])).toEqual([
      ["confirmed", null, day(9), null],
    ]);
  });

  it("needs an approved request, one visit at a time, and a day that has not passed", async () => {
    const { approve, confirm } = await world();
    await expect(confirm()).rejects.toMatchObject({ code: "request_not_approved" });
    await approve();
    await expect(confirm({ date: day(-1) })).rejects.toMatchObject({ code: "appointment_past" });
    await confirm();
    await expect(confirm({ date: day(12) })).rejects.toMatchObject({ code: "appointment_exists" });
    expect(await prisma.maintenanceIntervention.count()).toBe(1);
  });

  it("is reserved to people who schedule maintenance", async () => {
    const { chief, client, request, approve } = await world();
    await approve();
    const finance = await actor("finance");
    for (const ctx of [chief.ctx, finance.ctx, client.ctx]) {
      await expect(confirmAppointment(ctx, { requestId: request.id, date: day(9) })).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
});

describe("assigning the visit (MRQ-09, MRQ-12, MRQ-13)", () => {
  it("gives it to a chief, who is notified and finds it in their work", async () => {
    const { admin, chief, client, elevator, request, approve, confirm, told } = await world();
    await approve();
    const visit = await confirm({ instructions: "Bring the door operator kit.", priority: "high" });

    await assignIntervention(admin.ctx, { interventionId: visit.id, assigneeId: chief.user.id, internalNotes: "Customer is sensitive to delays." });

    expect(await told(chief.user.id, "maintenance_intervention.assigned")).toEqual([
      {
        title: `New intervention: ${visit.reference}`,
        body: `Royal Palace Hotel, Main building. ${shown(day(9))} at 10:00.`,
        linkPath: `/field/interventions/${visit.id}`,
      },
    ]);
    const mine = await listMyInterventions(chief.ctx);
    expect(mine).toEqual([
      expect.objectContaining({
        id: visit.id,
        reference: visit.reference,
        status: "assigned",
        scheduledDate: day(9),
        scheduledTime: "10:00",
        priority: "high",
        customerName: "Royal Palace Hotel",
        buildingName: "Main building",
        elevatorReference: elevator.reference,
        category: "door_problem",
      }),
    ]);

    const forAdmin = await getMaintenanceRequest(admin.ctx, request.id);
    expect(forAdmin.visit).toMatchObject({ status: "assigned", assigneeId: chief.user.id, assigneeName: expect.stringMatching(/^Test User/) });

    // The client learns nothing of who was assigned (CLP-05).
    const forClient = await getPortalRequest(client.ctx, request.id);
    expect(forClient.status.key).toBe("appointment_confirmed");
    expect(JSON.stringify(forClient)).not.toContain("Test User");
    expect(JSON.stringify(forClient)).not.toContain("sensitive to delays");
    expect(await prisma.notification.count({ where: { recipientId: client.id, type: { startsWith: "maintenance_intervention" } } })).toBe(0);
  });

  it("can confirm the appointment and assign in one step", async () => {
    const { chief, approve, confirm } = await world();
    await approve();
    const visit = await confirm({ assigneeId: chief.user.id });
    expect(visit.status).toBe("assigned");
    expect((await listMyInterventions(chief.ctx)).map((entry) => entry.id)).toEqual([visit.id]);
  });

  it("shows the chief the original request, and nothing to a chief who is not assigned (MEX-01)", async () => {
    const { chief, otherChief, elevator, request, approve, confirm } = await world();
    await approve();
    const visit = await confirm({ assigneeId: chief.user.id, instructions: "Bring the door operator kit." });

    const detail = await getMyIntervention(chief.ctx, visit.id);
    expect(detail).toMatchObject({
      reference: visit.reference,
      status: "assigned",
      instructions: "Bring the door operator kit.",
      requestReference: request.reference,
      description: "The doors close too fast.",
      urgency: "high",
      elevatorReference: elevator.reference,
      customerName: "Royal Palace Hotel",
    });
    // The client's photo opens for the chief who has the visit, and for no other chief.
    expect(detail.attachments.map((file) => file.name)).toEqual(["door.png"]);
    await expect(openFile(chief.ctx, detail.attachments[0].fileId)).resolves.toBeTruthy();
    await expect(openFile(otherChief.ctx, detail.attachments[0].fileId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getMyIntervention(otherChief.ctx, visit.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await listMyInterventions(otherChief.ctx)).toEqual([]);
  });

  it("keeps the earlier assignment on record when the visit goes to someone else, and tells both", async () => {
    const { admin, chief, otherChief, approve, confirm, told } = await world();
    await approve();
    const visit = await confirm({ assigneeId: chief.user.id });

    await assignIntervention(admin.ctx, { interventionId: visit.id, assigneeId: otherChief.user.id });

    const rows = await prisma.maintenanceAssignment.findMany({ where: { interventionId: visit.id }, orderBy: { assignedAt: "asc" } });
    expect(rows.map((row) => [row.assigneeId, row.endedAt !== null, row.endedById])).toEqual([
      [chief.user.id, true, admin.user.id],
      [otherChief.user.id, false, null],
    ]);
    expect(await listMyInterventions(chief.ctx)).toEqual([]);
    expect((await listMyInterventions(otherChief.ctx)).map((entry) => entry.id)).toEqual([visit.id]);
    expect((await told(chief.user.id, "maintenance_intervention.unassigned")).map((n) => n.title)).toEqual([
      `Intervention given to someone else: ${visit.reference}`,
    ]);
    expect(await told(otherChief.user.id, "maintenance_intervention.assigned")).toHaveLength(1);
  });

  it("accepts only people who carry out maintenance", async () => {
    const { admin, chief, client, approve, confirm } = await world();
    await approve();
    const visit = await confirm();
    const finance = await actor("finance");
    for (const assigneeId of [finance.user.id, client.id]) {
      await expect(assignIntervention(admin.ctx, { interventionId: visit.id, assigneeId })).rejects.toMatchObject({
        code: "assignee_not_allowed",
      });
    }
    expect((await listMaintenanceAssignees(admin.ctx)).map((person) => person.id)).toContain(chief.user.id);
    expect((await listMaintenanceAssignees(admin.ctx)).map((person) => person.id)).not.toContain(finance.user.id);
  });

  it("is reserved to people who assign maintenance", async () => {
    const { chief, client, approve, confirm } = await world();
    await approve();
    const visit = await confirm();
    for (const ctx of [chief.ctx, client.ctx]) {
      await expect(assignIntervention(ctx, { interventionId: visit.id, assigneeId: chief.user.id })).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
});

describe("moving the appointment (Scenario E variant, MHI-04)", () => {
  it("keeps the old date in the history with the reason, and tells the client and the chief", async () => {
    const { admin, chief, client, request, approve, confirm, told, preferred } = await world();
    await approve();
    const visit = await confirm({ assigneeId: chief.user.id });

    await rescheduleIntervention(admin.ctx, { interventionId: visit.id, date: day(11), time: "14:30", reason: "The spare part arrives later." });

    expect(await preferred()).toEqual(day(7));
    const detail = await getMaintenanceRequest(admin.ctx, request.id);
    expect(detail.visit).toMatchObject({ scheduledDate: day(11), scheduledTime: "14:30", status: "assigned" });
    expect(detail.schedule.map((change) => [change.type, change.previousDate, change.previousTime, change.newDate, change.newTime, change.reason])).toEqual([
      ["confirmed", null, null, day(9), "10:00", null],
      ["rescheduled", day(9), "10:00", day(11), "14:30", "The spare part arrives later."],
    ]);
    expect((await getPortalRequest(client.ctx, request.id)).appointment).toEqual({ date: day(11), time: "14:30" });

    expect(await told(client.id, "maintenance_request.appointment_rescheduled")).toEqual([
      {
        title: `Appointment moved: ${request.reference}`,
        body: `New date: ${shown(day(11))} at 14:30. The spare part arrives later.`,
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
    expect((await told(chief.user.id, "maintenance_intervention.rescheduled")).map((n) => n.title)).toEqual([
      `Intervention moved: ${visit.reference}`,
    ]);
  });

  it("needs a reason and a different date or time", async () => {
    const { admin, approve, confirm } = await world();
    await approve();
    const visit = await confirm();
    const move = (extra: object) => rescheduleIntervention(admin.ctx, { interventionId: visit.id, date: day(11), reason: "Later.", ...extra });
    await expect(move({ reason: " " })).rejects.toMatchObject({ code: "reason_required" });
    await expect(move({ date: day(9), time: "10:00" })).rejects.toMatchObject({ code: "same_appointment" });
    await expect(move({ date: day(-2) })).rejects.toMatchObject({ code: "appointment_past" });
  });
});

describe("what needs a decision", () => {
  it("lists an approved request without appointment, then a visit nobody carries out", async () => {
    const { admin, chief, request, approve, confirm } = await world();
    const titles = async () => (await getAttention(admin.ctx)).map((item) => [item.title, item.href]);

    await approve();
    expect(await titles()).toContainEqual([`Set the appointment: ${request.reference}`, `/admin/maintenance/${request.id}`]);

    const visit = await confirm();
    expect(await titles()).toContainEqual([`Assign the visit: ${visit.reference}`, `/admin/maintenance/${request.id}`]);
    expect((await titles()).some(([title]) => title.startsWith("Set the appointment"))).toBe(false);

    await assignIntervention(admin.ctx, { interventionId: visit.id, assigneeId: chief.user.id });
    expect((await titles()).some(([title]) => title.startsWith("Assign the visit"))).toBe(false);
  });
});

describe("database guards", () => {
  it("allows one open visit per request", async () => {
    const { admin, request, approve, confirm } = await world();
    await approve();
    await confirm();
    await expect(
      prisma.maintenanceIntervention.create({
        data: { reference: "INT-TEST-2", requestId: request.id, scheduledDate: day(20), createdById: admin.user.id },
      }),
    ).rejects.toThrow();
  });

  it("keeps the schedule history append-only and a reschedule without reason out", async () => {
    const { admin, request, approve, confirm } = await world();
    await approve();
    const visit = await confirm();
    await expect(prisma.$executeRaw`UPDATE maintenance_schedule_changes SET new_date = new_date + 1`).rejects.toThrow();
    await expect(prisma.$executeRaw`DELETE FROM maintenance_schedule_changes`).rejects.toThrow();
    await expect(
      prisma.maintenanceScheduleChange.create({
        data: { requestId: request.id, interventionId: visit.id, changeType: "rescheduled", newDate: day(30), actorId: admin.user.id },
      }),
    ).rejects.toThrow();
  });
});
