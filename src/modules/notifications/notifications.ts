import type { PermissionKey } from "@/domain/permissions";
import { listActiveUserIdsWithPermission } from "@/modules/identity";
import { prisma, type Tx } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import { publishLive } from "@/server/live";
import type { AccessContext } from "@/server/policy/can";
import { queueEmails } from "./email";
import { queueWhatsapp } from "./whatsapp";

export type NotificationMessage = {
  type: string;
  title: string;
  body?: string;
  // Must point inside the recipient's own area (/admin, /field or /portal).
  linkPath: string;
  entityType?: string;
  entityId?: string;
  // Same key + same recipient = created once (daily deadline and overdue notices).
  dedupeKey?: string;
};

// Call inside the transaction of the business change, so the notification
// exists if and only if the change was committed.
export async function notify(tx: Tx, input: NotificationMessage & { recipientIds: string[] }): Promise<void> {
  await notifyMany(tx, [input]);
}

// Several messages in one statement (the daily notices). Answers how many
// notifications were created: one that exists already (same recipient, same
// uniqueness key) is neither created nor announced again.
export async function notifyMany(tx: Tx, inputs: (NotificationMessage & { recipientIds: string[] })[]): Promise<number> {
  const data = inputs.flatMap(({ recipientIds, ...message }) => recipientIds.map((recipientId) => ({ recipientId, ...message })));
  if (data.length === 0) return 0;
  const created = await tx.notification.createManyAndReturn({
    data,
    skipDuplicates: true,
    select: { id: true, recipientId: true, title: true, linkPath: true },
  });
  // The same messages by email, for the people who want them (./email.ts).
  await queueEmails(
    tx,
    created.map((row) => row.id),
  );
  // And by WhatsApp, for the people who chose it (./whatsapp.ts).
  await queueWhatsapp(
    tx,
    created.map((row) => row.id),
  );
  // Tells the recipients' open screens at once (src/server/live.ts).
  const announcements = new Map<string, { title: string; linkPath: string; userIds: string[] }>();
  for (const row of created) {
    const key = `${row.linkPath}\n${row.title}`;
    const entry = announcements.get(key) ?? { title: row.title, linkPath: row.linkPath, userIds: [] };
    entry.userIds.push(row.recipientId);
    announcements.set(key, entry);
  }
  for (const announcement of announcements.values()) await publishLive(tx, { type: "notified", ...announcement });
  return created.length;
}

// Notifies every active user whose roles grant the permission.
export async function notifyHolders(tx: Tx, permission: PermissionKey, message: NotificationMessage): Promise<void> {
  await notify(tx, { ...message, recipientIds: await listActiveUserIdsWithPermission(tx, permission) });
}

export function listNotifications(ctx: AccessContext, options: { limit?: number } = {}) {
  return prisma.notification.findMany({
    where: { recipientId: ctx.userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: options.limit ?? 50,
    select: { id: true, type: true, title: true, body: true, linkPath: true, readAt: true, createdAt: true },
  });
}

export function countUnreadNotifications(ctx: AccessContext): Promise<number> {
  return prisma.notification.count({ where: { recipientId: ctx.userId, readAt: null } });
}

export async function markNotificationRead(
  ctx: AccessContext,
  notificationId: string,
): Promise<{ linkPath: string }> {
  // The recipient filter is part of the query: another user's notification is simply not found.
  const own = await prisma.notification.findFirst({
    where: { id: notificationId, recipientId: ctx.userId },
    select: { linkPath: true },
  });
  if (!own) throw new NotFoundError();
  await prisma.notification.updateMany({
    where: { id: notificationId, recipientId: ctx.userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { linkPath: own.linkPath };
}

export async function markAllNotificationsRead(ctx: AccessContext): Promise<void> {
  await prisma.notification.updateMany({
    where: { recipientId: ctx.userId, readAt: null },
    data: { readAt: new Date() },
  });
}
