import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notify,
  notifyHolders,
} from "@/server/services/notifications";
import { actor, createUser } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const message = { type: "task.assigned", title: "New task", linkPath: "/field/tasks/1" };

describe("notify", () => {
  it("creates one unread notification per recipient", async () => {
    const a = await actor("project_chief");
    const b = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, recipientIds: [a.user.id, b.user.id] }));

    expect(await countUnreadNotifications(a.ctx)).toBe(1);
    expect(await countUnreadNotifications(b.ctx)).toBe(1);
  });

  it("creates nothing when the surrounding transaction fails", async () => {
    const a = await actor("project_chief");
    await expect(
      prisma.$transaction(async (tx) => {
        await notify(tx, { ...message, recipientIds: [a.user.id] });
        throw new Error("the business change failed");
      }),
    ).rejects.toThrow("the business change failed");

    expect(await countUnreadNotifications(a.ctx)).toBe(0);
  });

  it("creates a notice with the same dedupe key only once per recipient", async () => {
    const a = await actor("project_chief");
    for (let i = 0; i < 2; i++) {
      await prisma.$transaction((tx) =>
        notify(tx, { ...message, recipientIds: [a.user.id], dedupeKey: "task.overdue:1:2026-12-05" }),
      );
    }
    expect(await countUnreadNotifications(a.ctx)).toBe(1);
  });
});

describe("notifyHolders", () => {
  it("reaches every active user holding the permission, and nobody else", async () => {
    const admin = await actor("admin");
    const superAdmin = await actor("super_admin");
    const chief = await actor("project_chief");
    const formerAdmin = await createUser({ roles: ["admin"], status: "deactivated" });

    await prisma.$transaction((tx) => notifyHolders(tx, "completion.review", message));

    const recipients = (await prisma.notification.findMany()).map((n) => n.recipientId).sort();
    expect(recipients).toEqual([admin.user.id, superAdmin.user.id].sort());
    expect(recipients).not.toContain(chief.user.id);
    expect(recipients).not.toContain(formerAdmin.id);
  });
});

describe("reading notifications", () => {
  it("lists only one's own notifications, newest first", async () => {
    const a = await actor("project_chief");
    const b = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, title: "First", recipientIds: [a.user.id] }));
    await prisma.$transaction((tx) => notify(tx, { ...message, title: "Second", recipientIds: [a.user.id] }));
    await prisma.$transaction((tx) => notify(tx, { ...message, title: "For B", recipientIds: [b.user.id] }));

    const list = await listNotifications(a.ctx);
    expect(list.map((n) => n.title)).toEqual(["Second", "First"]);
  });

  it("marks one notification as read", async () => {
    const a = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, recipientIds: [a.user.id] }));
    const [notification] = await listNotifications(a.ctx);

    await markNotificationRead(a.ctx, notification.id);

    expect(await countUnreadNotifications(a.ctx)).toBe(0);
    expect((await listNotifications(a.ctx))[0].readAt).toBeInstanceOf(Date);
  });

  it("returns where the notification leads when it is marked as read", async () => {
    const a = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, recipientIds: [a.user.id] }));
    const [notification] = await listNotifications(a.ctx);

    expect(await markNotificationRead(a.ctx, notification.id)).toEqual({ linkPath: "/field/tasks/1" });
  });

  it("does not let a user mark someone else's notification as read", async () => {
    const a = await actor("project_chief");
    const b = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, recipientIds: [a.user.id] }));
    const [notification] = await listNotifications(a.ctx);

    await expect(markNotificationRead(b.ctx, notification.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await countUnreadNotifications(a.ctx)).toBe(1);
  });

  it("marks all of one's own notifications as read and leaves others alone", async () => {
    const a = await actor("project_chief");
    const b = await actor("project_chief");
    await prisma.$transaction((tx) => notify(tx, { ...message, recipientIds: [a.user.id, a.user.id, b.user.id] }));

    await markAllNotificationsRead(a.ctx);

    expect(await countUnreadNotifications(a.ctx)).toBe(0);
    expect(await countUnreadNotifications(b.ctx)).toBe(1);
  });
});
