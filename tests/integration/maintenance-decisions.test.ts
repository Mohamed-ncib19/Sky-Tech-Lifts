import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer, listPortalBuildings } from "@/modules/customers";
import { getAttention } from "@/modules/dashboard";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import {
  addInternalNote,
  decideMaintenanceRequest,
  getMaintenanceRequest,
  getPortalRequest,
  replyToMaintenanceRequest,
  submitMaintenanceRequest,
} from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// What the administration decides on a request (MRQ-04..06, MRQ-10), what the
// client is told (NTF-04) and how the client answers a question (CLP-13).

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

async function world() {
  const admin = await actor("admin");
  const client = async (name: string, email: string) => {
    const customer = await createCustomer(admin.ctx, { name });
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: `${name} building` });
    await createProject(admin.ctx, { name: `${name} lifts`, customerId: customer.id, buildingId: building.id, elevatorCount: 1 });
    const { user } = await createClientUser(admin.ctx, {
      customerId: customer.id,
      fullName: `${name} manager`,
      email,
      access: { kind: "password", password: "Client-initial-7" },
    });
    const ctx = (await loadAccessContext(prisma, user.id))!;
    return { id: user.id, ctx, elevatorId: (await listPortalBuildings(ctx))[0].elevators[0].id };
  };
  const leila = await client("Hotel", "leila@hotel.example");
  const sami = await client("Mall", "sami@mall.example");
  const request = await submitMaintenanceRequest(leila.ctx, {
    elevatorId: leila.elevatorId,
    preferredDate: day(7),
    category: "door_problem",
    urgency: "high",
    description: "The doors close too fast.",
  });
  const status = async () => (await prisma.maintenanceRequest.findUniqueOrThrow({ where: { id: request.id } })).status;
  const told = (recipientId: string, type: string) =>
    prisma.notification.findMany({ where: { recipientId, type }, select: { title: true, body: true, linkPath: true } });
  return { admin, leila, sami, request, status, told };
}

describe("when a request is submitted", () => {
  it("tells the client it was received (NTF-04)", async () => {
    const { leila, request, told } = await world();
    expect(await told(leila.id, "maintenance_request.received")).toEqual([
      {
        title: `Request received: ${request.reference}`,
        body: "We review it and confirm the appointment. Your preferred date is not an appointment yet.",
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
  });
});

describe("approving", () => {
  it("approves the request, records who did it and tells the client", async () => {
    const { admin, leila, request, status, told } = await world();

    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });

    expect(await status()).toBe("approved");
    const detail = await getPortalRequest(leila.ctx, request.id);
    expect(detail.status).toEqual({ key: "awaiting_appointment", label: "Approved, awaiting appointment" });
    expect(detail.appointment).toBeNull();
    expect(detail.events.map((event) => [event.type, event.actorName])).toEqual([
      ["request_submitted", "Hotel manager"],
      // Who decided is an employee: the client is not shown the name (CLP-05).
      ["request_approved", null],
    ]);
    expect(await told(leila.id, "maintenance_request.approved")).toEqual([
      {
        title: `Request approved: ${request.reference}`,
        body: "We will confirm the appointment date.",
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
  });

  it("takes the request off the list of what needs a decision", async () => {
    const { admin, request } = await world();
    const waiting = async () => (await getAttention(admin.ctx)).filter((item) => item.kind === "maintenance_request").length;
    expect(await waiting()).toBe(1);
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });
    expect(await waiting()).toBe(0);
  });

  it("cannot be decided twice", async () => {
    const { admin, request } = await world();
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });
    await expect(
      decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "reject", text: "Changed my mind." }),
    ).rejects.toMatchObject({ code: "request_already_decided" });
  });
});

describe("rejecting (MRQ-05)", () => {
  it("needs a reason, which the client reads", async () => {
    const { admin, leila, request, status, told } = await world();

    await expect(decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "reject", text: " " })).rejects.toMatchObject({
      code: "reason_required",
    });
    expect(await status()).toBe("pending_admin_review");

    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "reject", text: "This elevator is not under contract." });

    expect(await status()).toBe("rejected");
    const detail = await getPortalRequest(leila.ctx, request.id);
    expect(detail.status.label).toBe("Rejected");
    expect(detail.rejectionReason).toBe("This elevator is not under contract.");
    expect(await told(leila.id, "maintenance_request.rejected")).toEqual([
      {
        title: `Request rejected: ${request.reference}`,
        body: "This elevator is not under contract.",
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
  });
});

describe("asking for information and the client's answer (MRQ-06, CLP-13)", () => {
  it("shows the question to the client and waits", async () => {
    const { admin, leila, request, status, told } = await world();

    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "request_info", text: "On which floor does it happen?" });

    expect(await status()).toBe("info_requested");
    const detail = await getPortalRequest(leila.ctx, request.id);
    expect(detail.status.label).toBe("More information needed");
    expect(detail.messages.map((message) => [message.body, message.fromClient, message.authorName])).toEqual([
      ["On which floor does it happen?", false, null],
    ]);
    expect(await told(leila.id, "maintenance_request.info_requested")).toEqual([
      {
        title: `More information needed: ${request.reference}`,
        body: "On which floor does it happen?",
        linkPath: `/portal/requests/${request.id}`,
      },
    ]);
  });

  it("returns to review when the client answers, and tells the reviewers", async () => {
    const { admin, leila, request, status, told } = await world();
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "request_info", text: "On which floor?" });

    await replyToMaintenanceRequest(leila.ctx, { requestId: request.id, body: "On the ground floor, every morning." });

    expect(await status()).toBe("pending_admin_review");
    const detail = await getMaintenanceRequest(admin.ctx, request.id);
    expect(detail.messages.map((message) => [message.body, message.fromClient, message.authorName])).toEqual([
      ["On which floor?", false, expect.stringMatching(/^Test User/)],
      ["On the ground floor, every morning.", true, "Hotel manager"],
    ]);
    expect(detail.events.map((event) => event.type)).toEqual(["request_submitted", "info_requested", "client_replied"]);
    expect(await told(admin.user.id, "maintenance_request.client_replied")).toEqual([
      {
        title: `Client answered: ${request.reference}`,
        body: "On the ground floor, every morning.",
        linkPath: `/admin/maintenance/${request.id}`,
      },
    ]);
    expect((await getAttention(admin.ctx)).some((item) => item.kind === "maintenance_request")).toBe(true);
  });

  it("accepts an answer only to a question, with a text, from the request's own client", async () => {
    const { admin, leila, sami, request } = await world();
    const reply = (ctx: typeof leila.ctx, body: string) => replyToMaintenanceRequest(ctx, { requestId: request.id, body });

    await expect(reply(leila.ctx, "Hello?")).rejects.toMatchObject({ code: "nothing_to_answer" });
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "request_info", text: "On which floor?" });
    await expect(reply(leila.ctx, "  ")).rejects.toMatchObject({ code: "reply_required" });
    await expect(reply(sami.ctx, "Not mine")).rejects.toBeInstanceOf(NotFoundError);
    await expect(reply(admin.ctx, "Not a client")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("can still be approved while waiting for the answer", async () => {
    const { admin, request, status } = await world();
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "request_info", text: "On which floor?" });
    await decideMaintenanceRequest(admin.ctx, { requestId: request.id, decision: "approve" });
    expect(await status()).toBe("approved");
  });
});

describe("internal notes (MRQ-10)", () => {
  it("are kept for the administration and never reach the client", async () => {
    const { admin, leila, request } = await world();
    const before = await prisma.notification.count({ where: { recipientId: leila.id } });

    await addInternalNote(admin.ctx, { requestId: request.id, body: "Customer is late on payments. Check before scheduling." });

    const forAdmin = await getMaintenanceRequest(admin.ctx, request.id);
    expect(forAdmin.internalNotes.map((note) => note.body)).toEqual(["Customer is late on payments. Check before scheduling."]);
    expect(forAdmin.messages).toEqual([]);

    const forClient = await getPortalRequest(leila.ctx, request.id);
    expect(JSON.stringify(forClient)).not.toContain("late on payments");
    expect(forClient).not.toHaveProperty("internalNotes");
    expect(forClient.events.map((event) => event.type)).toEqual(["request_submitted"]);
    expect(await prisma.notification.count({ where: { recipientId: leila.id } })).toBe(before);
  });

  it("need a text", async () => {
    const { admin, request } = await world();
    await expect(addInternalNote(admin.ctx, { requestId: request.id, body: "" })).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("who may decide", () => {
  it("only the people who review requests", async () => {
    const { leila, request, status } = await world();
    const chief = await actor("project_chief");
    const finance = await actor("finance");
    for (const ctx of [chief.ctx, finance.ctx, leila.ctx]) {
      await expect(decideMaintenanceRequest(ctx, { requestId: request.id, decision: "approve" })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(addInternalNote(ctx, { requestId: request.id, body: "x" })).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await status()).toBe("pending_admin_review");
  });
});
