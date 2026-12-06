import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { getAttention } from "@/modules/dashboard";
import { openFile } from "@/modules/files";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  addInterventionPhotos,
  assignIntervention,
  confirmAppointment,
  decideMaintenanceRequest,
  getMaintenanceRequest,
  getMyIntervention,
  getPortalRequest,
  removeInterventionPhoto,
  reviewReport,
  saveReport,
  startIntervention,
  submitMaintenanceRequest,
  submitReport,
} from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Carrying out a visit and validating its report (MEX-01..10, Scenario F):
// the person who was given the visit starts it, writes the report and sends
// it; someone else validates it. A corrected report is a new version, and a
// follow-up is a new visit: nothing that was sent is ever rewritten.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const YEAR = new Date().getFullYear();
const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
const shown = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(date);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const REPORT = {
  workPerformed: "Replaced the door operator belt and adjusted the closing speed.",
  technicalFindings: "The belt was worn; the speed parameter was set too high.",
  recommendations: "Check the belt again at the next inspection.",
  outcome: "resolved" as const,
  parts: [{ name: "Door operator belt", number: "DB-220", quantity: 1, unit: "piece" }],
};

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
    description: "The doors close too fast.",
  });
  await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });
  const visit = await confirmAppointment(admin.ctx, { requestId: request.id, date: day(0), time: "10:00", assigneeId: chief.user.id });

  const told = (recipientId: string, type: string) =>
    prisma.notification.findMany({ where: { recipientId, type }, select: { title: true, body: true, linkPath: true } });
  const visitRow = (id = visit.id) => prisma.maintenanceIntervention.findUniqueOrThrow({ where: { id } });
  const nameOf = async (who: { user: { id: string } }) =>
    (await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: who.user.id } })).fullName;
  const requestStatus = async () => (await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: request.id } })).status;
  // The chief starts the visit and sends a complete report with one photo before and one after.
  const send = async (id = visit.id, by = chief) => {
    await startIntervention(by.ctx, id);
    await addInterventionPhotos(by.ctx, { interventionId: id, phase: "before", photos: [{ name: "before.png", bytes: PNG }] });
    await addInterventionPhotos(by.ctx, { interventionId: id, phase: "after", photos: [{ name: "after.png", bytes: PNG }] });
    await submitReport(by.ctx, { interventionId: id, ...REPORT, endedAt: minutesAgo(0) });
  };
  return { admin, chief, otherChief, client, request, visit, told, visitRow, requestStatus, send, nameOf };
}

describe("starting the visit (MEX-02)", () => {
  it("the assigned person starts it once; the client reads In progress", async () => {
    const { chief, client, request, visit, visitRow } = await world();

    await startIntervention(chief.ctx, visit.id);

    const row = await visitRow();
    expect(row.status).toBe("in_progress");
    expect(row.startedAt).toBeInstanceOf(Date);
    const mine = await getMyIntervention(chief.ctx, visit.id);
    expect(mine.status).toBe("in_progress");
    expect(mine.report).toMatchObject({ versionNo: 1, status: "draft", workPerformed: null, parts: [] });

    const portal = await getPortalRequest(client.ctx, request.id);
    expect(portal.status.key).toBe("in_progress");
    expect(portal.events.map((event) => event.type)).toContain("intervention_started");

    await expect(startIntervention(chief.ctx, visit.id)).rejects.toMatchObject({ code: "visit_already_started" });
  });

  it("is refused to anyone who was not given the visit", async () => {
    const { admin, otherChief, client, visit, visitRow } = await world();

    await expect(startIntervention(otherChief.ctx, visit.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(startIntervention(admin.ctx, visit.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(startIntervention(client.ctx, visit.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await visitRow()).status).toBe("assigned");
  });
});

describe("writing the report (MEX-03)", () => {
  it("keeps the draft, its parts and its photographs until it is sent", async () => {
    const { chief, visit } = await world();
    await expect(saveReport(chief.ctx, { interventionId: visit.id, workPerformed: "Too early." })).rejects.toMatchObject({
      code: "visit_not_started",
    });
    await startIntervention(chief.ctx, visit.id);

    await saveReport(chief.ctx, { interventionId: visit.id, workPerformed: "First notes.", parts: [{ name: "Fuse", quantity: 2 }] });
    await saveReport(chief.ctx, { interventionId: visit.id, ...REPORT });
    const [before] = await addInterventionPhotos(chief.ctx, {
      interventionId: visit.id,
      phase: "before",
      photos: [{ name: "before.png", bytes: PNG }],
    });
    const [extra] = await addInterventionPhotos(chief.ctx, {
      interventionId: visit.id,
      phase: "after",
      photos: [{ name: "wrong.png", bytes: PNG }],
    });
    await removeInterventionPhoto(chief.ctx, extra.id);

    const mine = await getMyIntervention(chief.ctx, visit.id);
    expect(mine.report).toMatchObject({
      versionNo: 1,
      status: "draft",
      workPerformed: REPORT.workPerformed,
      technicalFindings: REPORT.technicalFindings,
      recommendations: REPORT.recommendations,
      outcome: "resolved",
      parts: [{ name: "Door operator belt", number: "DB-220", quantity: 1, unit: "piece" }],
    });
    expect(mine.photos).toMatchObject([{ id: before.id, name: "before.png", phase: "before", frozen: false }]);
  });

  it("is refused to another chief, who cannot open its photographs either", async () => {
    const { chief, otherChief, client, visit } = await world();
    await startIntervention(chief.ctx, visit.id);
    const [photo] = await addInterventionPhotos(chief.ctx, {
      interventionId: visit.id,
      phase: "before",
      photos: [{ name: "before.png", bytes: PNG }],
    });

    await expect(saveReport(otherChief.ctx, { interventionId: visit.id, workPerformed: "Not mine." })).rejects.toBeInstanceOf(NotFoundError);
    await expect(openFile(otherChief.ctx, photo.fileId)).rejects.toBeInstanceOf(NotFoundError);
    // The client sees nothing of a report that has not been validated.
    await expect(openFile(client.ctx, photo.fileId)).rejects.toBeInstanceOf(NotFoundError);
    expect((await openFile(chief.ctx, photo.fileId)).name).toBe("before.png");
  });
});

describe("sending the report (MEX-04, MEX-05)", () => {
  it("needs the work performed, the result and the end time", async () => {
    const { chief, visit, visitRow } = await world();
    await startIntervention(chief.ctx, visit.id);

    await expect(submitReport(chief.ctx, { interventionId: visit.id, ...REPORT, workPerformed: " ", endedAt: minutesAgo(0) })).rejects.toMatchObject({
      code: "work_required",
    });
    await expect(submitReport(chief.ctx, { interventionId: visit.id, ...REPORT, outcome: undefined, endedAt: minutesAgo(0) })).rejects.toMatchObject({
      code: "outcome_required",
    });
    await expect(submitReport(chief.ctx, { interventionId: visit.id, ...REPORT })).rejects.toMatchObject({ code: "end_required" });
    expect((await visitRow()).status).toBe("in_progress");
  });

  it("hands the visit to the administration and freezes what was sent", async () => {
    const { admin, chief, client, request, visit, told, visitRow, send } = await world();

    await send();

    const row = await visitRow();
    expect(row.status).toBe("pending_admin_validation");
    expect(row.endedAt).toBeInstanceOf(Date);
    const mine = await getMyIntervention(chief.ctx, visit.id);
    expect(mine.report).toMatchObject({ versionNo: 1, status: "pending_validation", workPerformed: REPORT.workPerformed });
    expect(mine.photos.map((photo) => [photo.phase, photo.frozen])).toEqual([
      ["before", true],
      ["after", true],
    ]);

    // Nothing of it can change any more.
    await expect(saveReport(chief.ctx, { interventionId: visit.id, workPerformed: "Changed my mind." })).rejects.toMatchObject({ code: "report_closed" });
    await expect(removeInterventionPhoto(chief.ctx, mine.photos[0].id)).rejects.toMatchObject({ code: "report_closed" });
    await expect(
      addInterventionPhotos(chief.ctx, { interventionId: visit.id, phase: "after", photos: [{ name: "late.png", bytes: PNG }] }),
    ).rejects.toMatchObject({ code: "report_closed" });

    // The administration is told; the client still reads In progress and is told nothing.
    expect(await told(admin.user.id, "maintenance_report.submitted")).toEqual([
      {
        title: `Report to validate: ${visit.reference}`,
        body: "Royal Palace Hotel, Main building. Problem solved.",
        linkPath: `/admin/maintenance/${request.id}`,
      },
    ]);
    expect((await getPortalRequest(client.ctx, request.id)).status.key).toBe("in_progress");
    expect(await prisma.notification.count({ where: { recipientId: client.id, type: { startsWith: "maintenance_report" } } })).toBe(0);

    const attention = await getAttention(admin.ctx);
    expect(attention.find((item) => item.kind === "maintenance_report")).toMatchObject({
      title: `Validate the report: ${visit.reference}`,
      href: `/admin/maintenance/${request.id}`,
    });
  });

  it("shows the administration the whole report", async () => {
    const { admin, chief, request, visit, send, nameOf } = await world();
    await send();

    const detail = await getMaintenanceRequest(admin.ctx, request.id);

    expect(detail.visits).toHaveLength(1);
    expect(detail.visits[0]).toMatchObject({ reference: visit.reference, status: "pending_admin_validation", assigneeName: await nameOf(chief) });
    expect(detail.visits[0].reports).toMatchObject([
      {
        versionNo: 1,
        status: "pending_validation",
        workPerformed: REPORT.workPerformed,
        technicalFindings: REPORT.technicalFindings,
        recommendations: REPORT.recommendations,
        outcome: "resolved",
        submittedByName: await nameOf(chief),
        parts: [{ name: "Door operator belt", number: "DB-220", quantity: 1, unit: "piece" }],
        review: null,
      },
    ]);
    expect(detail.visits[0].reports[0].photos.map((photo) => [photo.name, photo.phase])).toEqual([
      ["before.png", "before"],
      ["after.png", "after"],
    ]);
  });
});

describe("validating the report (MEX-06, MEX-07, MEX-10)", () => {
  it("needs the right to validate reports", async () => {
    const { chief, otherChief, client, visit, send, visitRow } = await world();
    const finance = await actor("finance");
    await send();

    for (const ctx of [chief.ctx, otherChief.ctx, finance.ctx, client.ctx]) {
      await expect(reviewReport(ctx, { interventionId: visit.id, decision: "approve" })).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect((await visitRow()).status).toBe("pending_admin_validation");
  });

  it("an approval completes the visit, closes the request and tells the client and the chief", async () => {
    const { admin, chief, client, request, visit, told, visitRow, requestStatus, send, nameOf } = await world();
    await send();

    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });

    expect((await visitRow()).status).toBe("completed");
    expect(await requestStatus()).toBe("closed");
    expect(await told(client.id, "maintenance_request.completed")).toEqual([
      {
        title: `Maintenance completed: ${request.reference}`,
        body: "Main building. Problem solved.",
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
    expect(await told(chief.user.id, "maintenance_report.approved")).toEqual([
      { title: `Report approved: ${visit.reference}`, body: "The visit is completed.", linkPath: `/field/interventions/${visit.id}` },
    ]);
    await expect(reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" })).rejects.toMatchObject({ code: "nothing_to_validate" });

    const detail = await getMaintenanceRequest(admin.ctx, request.id);
    expect(detail.visits[0].reports[0]).toMatchObject({ status: "approved", review: { decision: "approved", reviewerName: await nameOf(admin) } });
    expect((await getAttention(admin.ctx)).filter((item) => item.kind.startsWith("maintenance"))).toEqual([]);
  });

  it("shows the client the completed visit, without the technical findings or who validated", async () => {
    const { admin, client, request, visit, send } = await world();
    await send();
    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });

    const portal = await getPortalRequest(client.ctx, request.id);

    expect(portal.status).toEqual({ key: "completed", label: "Completed" });
    expect(portal.visits).toMatchObject([
      {
        reference: visit.reference,
        workPerformed: REPORT.workPerformed,
        recommendations: REPORT.recommendations,
        outcome: "resolved",
        parts: [{ name: "Door operator belt", quantity: 1, unit: "piece" }],
      },
    ]);
    expect(portal.visits[0].photos.map((photo) => photo.phase)).toEqual(["before", "after"]);
    const json = JSON.stringify(portal);
    expect(json).not.toContain(REPORT.technicalFindings);
    expect(json).not.toContain("Test User");
    expect((await openFile(client.ctx, portal.visits[0].photos[0].fileId)).name).toBe("before.png");
  });

  it("a returned report comes back as a new version; the first one stays as it was sent", async () => {
    const { admin, chief, request, visit, told, visitRow, requestStatus, send } = await world();
    await send();

    await expect(reviewReport(admin.ctx, { interventionId: visit.id, decision: "reject", reason: " " })).rejects.toMatchObject({
      code: "reason_required",
    });
    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "reject", reason: "The part number is missing from the photos." });

    expect((await visitRow()).status).toBe("correction_requested");
    expect(await told(chief.user.id, "maintenance_report.returned")).toEqual([
      {
        title: `Report returned: ${visit.reference}`,
        body: "The part number is missing from the photos.",
        linkPath: `/field/interventions/${visit.id}`,
      },
    ]);

    // Version 2 starts from what version 1 said.
    const returned = await getMyIntervention(chief.ctx, visit.id);
    expect(returned.report).toMatchObject({
      versionNo: 2,
      status: "draft",
      workPerformed: REPORT.workPerformed,
      parts: [{ name: "Door operator belt" }],
      returned: { decision: "rejected", reason: "The part number is missing from the photos." },
    });

    await addInterventionPhotos(chief.ctx, { interventionId: visit.id, phase: "after", photos: [{ name: "label.png", bytes: PNG }] });
    await submitReport(chief.ctx, {
      interventionId: visit.id,
      ...REPORT,
      workPerformed: "Replaced the belt; photo of the part label added.",
      endedAt: minutesAgo(0),
    });
    expect((await visitRow()).status).toBe("pending_admin_validation");
    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });

    const reports = (await getMaintenanceRequest(admin.ctx, request.id)).visits[0].reports;
    expect(reports.map((report) => [report.versionNo, report.status, report.workPerformed, report.photos.length])).toEqual([
      [1, "rejected", REPORT.workPerformed, 2],
      [2, "approved", "Replaced the belt; photo of the part label added.", 3],
    ]);
    expect(reports[0].review).toMatchObject({ decision: "rejected", reason: "The part number is missing from the photos." });
    expect(await requestStatus()).toBe("closed");
  });

  it("a question returns the report the same way", async () => {
    const { admin, chief, visit, visitRow, send } = await world();
    await send();

    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "request_info", reason: "Which belt model did you fit?" });

    expect((await visitRow()).status).toBe("correction_requested");
    expect((await getMyIntervention(chief.ctx, visit.id)).report).toMatchObject({
      versionNo: 2,
      returned: { decision: "info_requested", reason: "Which belt model did you fit?" },
    });
  });
});

describe("a follow-up visit (MEX-08)", () => {
  it("is a new visit linked to the first; the request closes when the last one is validated", async () => {
    const { admin, chief, client, request, visit, told, visitRow, requestStatus, send } = await world();
    await send();

    await expect(
      reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve_with_follow_up", reason: "Replace the motor." }),
    ).rejects.toMatchObject({ code: "follow_up_date_required" });
    const { followUp } = await reviewReport(admin.ctx, {
      interventionId: visit.id,
      decision: "approve_with_follow_up",
      reason: "Replace the motor.",
      followUpDate: day(14),
      followUpTime: "09:00",
    });

    expect(followUp).toMatchObject({ reference: `INT-${YEAR}-0002` });
    expect((await visitRow()).status).toBe("completed");
    expect(await visitRow(followUp!.id)).toMatchObject({ status: "scheduled", parentInterventionId: visit.id, instructions: "Replace the motor." });
    expect(await requestStatus()).toBe("approved");

    // The client reads the new appointment; the first visit's report stays visible.
    const portal = await getPortalRequest(client.ctx, request.id);
    expect(portal.status.key).toBe("appointment_confirmed");
    expect(portal.appointment).toEqual({ date: day(14), time: "09:00" });
    expect(portal.visits.map((entry) => entry.reference)).toEqual([visit.reference]);
    expect(await told(client.id, "maintenance_request.follow_up_planned")).toEqual([
      {
        title: `Another visit is planned: ${request.reference}`,
        body: `${shown(day(14))} at 09:00.`,
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
    expect((await getAttention(admin.ctx)).find((item) => item.kind === "maintenance_to_assign")).toMatchObject({
      title: `Assign the visit: ${followUp!.reference}`,
    });

    // The second visit runs like the first; only then does the request close.
    await prisma.maintenanceIntervention.update({ where: { id: followUp!.id }, data: { scheduledDate: day(0) } });
    await assignIntervention(admin.ctx, { interventionId: followUp!.id, assigneeId: chief.user.id });
    await send(followUp!.id);
    await reviewReport(admin.ctx, { interventionId: followUp!.id, decision: "approve" });

    expect(await requestStatus()).toBe("closed");
    const visits = (await getMaintenanceRequest(admin.ctx, request.id)).visits;
    expect(visits.map((entry) => [entry.reference, entry.status, entry.followUpOf])).toEqual([
      [visit.reference, "completed", null],
      [followUp!.reference, "completed", visit.reference],
    ]);
  });
});

describe("guards in the database", () => {
  it("a sent report, its parts and its photographs cannot be rewritten or removed", async () => {
    const { visit, send } = await world();
    await send();
    const report = await prisma.maintenanceInterventionReport.findFirstOrThrow({ where: { interventionId: visit.id } });

    await expect(prisma.maintenanceInterventionReport.update({ where: { id: report.id }, data: { workPerformed: "Rewritten." } })).rejects.toThrow(
      /cannot be changed/,
    );
    await expect(prisma.maintenanceInterventionReport.delete({ where: { id: report.id } })).rejects.toThrow();
    await expect(prisma.maintenancePartUsed.deleteMany({ where: { reportId: report.id } })).rejects.toThrow(/cannot be changed/);
    await expect(prisma.maintenancePartUsed.create({ data: { reportId: report.id, partName: "Late part", quantity: 1 } })).rejects.toThrow(
      /cannot be changed/,
    );
    await expect(prisma.maintenanceInterventionPhoto.deleteMany({ where: { reportId: report.id } })).rejects.toThrow(/cannot be removed/);
  });

  it("the person who sent a report cannot be recorded as its reviewer, and a decision is never rewritten", async () => {
    const { admin, chief, visit, send } = await world();
    await send();
    const report = await prisma.maintenanceInterventionReport.findFirstOrThrow({ where: { interventionId: visit.id } });

    await expect(
      prisma.maintenanceReportReview.create({ data: { reportId: report.id, reviewerId: chief.user.id, decision: "approved" } }),
    ).rejects.toThrow(/cannot validate it/);
    await expect(
      prisma.maintenanceReportReview.create({ data: { reportId: report.id, reviewerId: admin.user.id, decision: "rejected" } }),
    ).rejects.toThrow();

    await reviewReport(admin.ctx, { interventionId: visit.id, decision: "approve" });
    await expect(prisma.maintenanceReportReview.updateMany({ where: { reportId: report.id }, data: { decision: "rejected", reason: "x" } })).rejects.toThrow();
    await expect(prisma.maintenanceInterventionReport.update({ where: { id: report.id }, data: { status: "rejected" } })).rejects.toThrow(
      /keeps its decision/,
    );
  });
});
