import nodemailer, { type Transporter } from "nodemailer";
import { prisma, type Tx } from "@/server/db";

// Notifications by email (NTF-05, P7-001). A notification is written first, as
// before; its email is queued in the same transaction and sent afterwards by
// the job loop, so a slow or failing mail server never slows or breaks the
// workflow. Nothing is queued while no mail server is configured.

const MAX_ATTEMPTS = 5;
const KEEP_SENT_DAYS = 30;

type Env = Record<string, string | undefined>;

// On when the server knows a mail server (SMTP_URL) and a sender (MAIL_FROM).
export const emailDeliveryOn = (env: Env = process.env) => Boolean(env.SMTP_URL && env.MAIL_FROM);

const oneLine = (text: string) => text.split(/\s+/).join(" ").slice(0, 200);

export function emailText(message: { title: string; body: string | null; linkPath: string }, appUrl = process.env.APP_URL): string {
  const base = appUrl ? (appUrl.endsWith("/") ? appUrl.slice(0, -1) : appUrl) : null;
  return [
    message.title,
    message.body,
    base ? `Open: ${base}${message.linkPath}` : null,
    "You receive this message because email notices are on for your account. You can switch them off on the Notifications page.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

// Queues one email per new notification whose recipient is active and wants
// emails. Two statements whatever the number of notifications.
export async function queueEmails(tx: Tx, notificationIds: string[]): Promise<number> {
  if (!emailDeliveryOn() || notificationIds.length === 0) return 0;
  const rows = await tx.notification.findMany({
    where: { id: { in: notificationIds }, recipient: { emailNotifications: true, status: "active" } },
    select: { title: true, body: true, linkPath: true, recipient: { select: { email: true } } },
  });
  if (rows.length === 0) return 0;
  const queued = await tx.emailOutbox.createMany({
    data: rows.map((row) => ({ toAddress: row.recipient.email, subject: oneLine(row.title), body: emailText(row) })),
  });
  return queued.count;
}

let transporter: Transporter | undefined;
const transport = () => (transporter ??= nodemailer.createTransport(process.env.SMTP_URL as string));

// Sends what is waiting. Rows are claimed first (each claim pushes the next
// attempt later), so several copies of the application never send the same
// message, and a message that keeps failing is retried up to five times.
export async function sendPendingEmails(limit = 25): Promise<{ sent: number; failed: number }> {
  if (!emailDeliveryOn()) return { sent: 0, failed: 0 };
  const claimed = await prisma.$queryRaw<{ id: string; to_address: string; subject: string; body: string }[]>`
    UPDATE "email_outbox" SET "attempts" = "attempts" + 1, "next_attempt_at" = now() + ("attempts" + 1) * interval '10 minutes'
    WHERE "id" IN (
      SELECT "id" FROM "email_outbox"
      WHERE "sent_at" IS NULL AND "next_attempt_at" <= now() AND "attempts" < ${MAX_ATTEMPTS}
      ORDER BY "next_attempt_at" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING "id", "to_address", "subject", "body"`;
  let sent = 0;
  for (const message of claimed) {
    try {
      await transport().sendMail({ from: process.env.MAIL_FROM, to: message.to_address, subject: message.subject, text: message.body });
      await prisma.emailOutbox.update({ where: { id: message.id }, data: { sentAt: new Date(), lastError: null } });
      sent += 1;
    } catch (error) {
      const reason = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      await prisma.emailOutbox.update({ where: { id: message.id }, data: { lastError: reason } });
    }
  }
  return { sent, failed: claimed.length - sent };
}

// Sent messages are kept thirty days, then removed.
export async function pruneSentEmails(): Promise<number> {
  const removed = await prisma.emailOutbox.deleteMany({ where: { sentAt: { lt: new Date(Date.now() - KEEP_SENT_DAYS * 86_400_000) } } });
  return removed.count;
}
