import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { notify } from "@/modules/notifications";
import { createProject } from "@/modules/projects";
import { createTask } from "@/modules/tasks";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { stopLive, subscribeLive, type LiveEvent } from "@/server/live";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Live updates (docs/DECISIONS.md D-017): every saved change is announced on a
// database channel; open screens listen and re-read. An announcement leaves the
// database only when its transaction commits.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const received: LiveEvent[] = [];
let unsubscribe = () => {};
beforeAll(async () => {
  unsubscribe = await subscribeLive((event) => received.push(event));
});
beforeEach(() => {
  received.length = 0;
});
afterAll(async () => {
  unsubscribe();
  await stopLive();
});

const eventually = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  return check();
};
const quietFor = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("live announcements", () => {
  it("announces a change once its transaction commits", async () => {
    await prisma.$transaction(async (tx) => {
      await writeAudit(tx, { actorId: null, action: "test.changed", entityType: "widget", entityId: undefined });
      // Still inside the transaction: nothing has left the database.
      await quietFor(150);
      expect(received).toEqual([]);
    });
    expect(await eventually(() => received.length > 0)).toBe(true);
    expect(received).toEqual([{ type: "changed", entity: "widget" }]);
  });

  it("announces nothing when the transaction is rolled back", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await writeAudit(tx, { actorId: null, action: "test.changed", entityType: "widget" });
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");
    await quietFor(300);
    expect(received).toEqual([]);
  });

  it("announces a notification to its recipients, with its title and link", async () => {
    const chief = await actor("project_chief");
    await prisma.$transaction((tx) =>
      notify(tx, { recipientIds: [chief.user.id], type: "test", title: "New task: Install rails", linkPath: "/field/tasks/1" }),
    );
    expect(await eventually(() => received.length > 0)).toBe(true);
    expect(received).toEqual([
      { type: "notified", userIds: [chief.user.id], title: "New task: Install rails", linkPath: "/field/tasks/1" },
    ]);
  });

  it("a real action announces both the change and the notification", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const project = await createProject(admin.ctx, { name: "Tower", newCustomer: { name: "T" }, newBuilding: { name: "T" } });
    received.length = 0;

    await createTask(admin.ctx, { projectId: project.id, title: "Install rails", assigneeId: chief.user.id });

    // Wait for these two events, not for a count: announcements of the setup
    // above can still arrive after the list was emptied.
    const arrived = () =>
      received.some((event) => event.type === "changed" && event.entity === "task") &&
      received.some((event) => event.type === "notified" && event.title === "New task: Install rails");
    expect(await eventually(arrived)).toBe(true);
    expect(received).toContainEqual({ type: "changed", entity: "task" });
    expect(received).toContainEqual(
      expect.objectContaining({ type: "notified", userIds: [chief.user.id], title: "New task: Install rails" }),
    );
  });

  it("stops delivering after unsubscribing", async () => {
    const seen: LiveEvent[] = [];
    const stop = await subscribeLive((event) => seen.push(event));
    stop();
    await prisma.$transaction((tx) => writeAudit(tx, { actorId: null, action: "test.changed", entityType: "widget" }));
    expect(await eventually(() => received.length > 0)).toBe(true);
    expect(seen).toEqual([]);
  });
});
