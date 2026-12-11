import { toWhatsappNumber } from "@/domain/phone";
import { prisma, type Tx } from "@/server/db";
import { emailDeliveryOn } from "./email";

// Messages by WhatsApp, through the WhatsApp Business Cloud API (Meta). Built
// like the email queue (./email.ts): a message is queued in the transaction of
// what it announces and sent afterwards by the job loop, so a slow or failing
// service never slows or breaks the work. Nothing is queued while the service
// is not configured.
//
// Configuration (environment):
//   WHATSAPP_TOKEN            the access token of the WhatsApp Business account
//   WHATSAPP_PHONE_NUMBER_ID  the id of the sending number, from Meta
//   WHATSAPP_TEMPLATE         optional: an approved template with one body
//                             parameter ({{1}}). Meta lets a business start a
//                             conversation only with an approved template; a
//                             plain text message is delivered only within 24
//                             hours of the person's last message.
//   WHATSAPP_TEMPLATE_LANG    the template's language (default "fr")
//   WHATSAPP_COUNTRY_CODE     for numbers typed without one (default "216")

const MAX_ATTEMPTS = 5;
const KEEP_SENT_DAYS = 30;
const API = "https://graph.facebook.com/v21.0";

type Env = Record<string, string | undefined>;

export const whatsappDeliveryOn = (env: Env = process.env) => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

export const whatsappNumber = (raw: string | null | undefined) => toWhatsappNumber(raw, process.env.WHATSAPP_COUNTRY_CODE || "216");

export function whatsappText(message: { title: string; body: string | null; linkPath?: string }, appUrl = process.env.APP_URL): string {
  const base = appUrl ? (appUrl.endsWith("/") ? appUrl.slice(0, -1) : appUrl) : null;
  return [`*${message.title}*`, message.body, base && message.linkPath ? `${base}${message.linkPath}` : null].filter(Boolean).join("\n\n").slice(0, 1000);
}

// One message per new notification whose recipient is active, chose WhatsApp
// and has a phone number on their profile (employee or client).
export async function queueWhatsapp(tx: Tx, notificationIds: string[]): Promise<number> {
  if (!whatsappDeliveryOn() || notificationIds.length === 0) return 0;
  const rows = await tx.notification.findMany({
    where: { id: { in: notificationIds }, recipient: { whatsappNotifications: true, status: "active" } },
    select: {
      title: true,
      body: true,
      linkPath: true,
      recipient: { select: { employeeProfile: { select: { phone: true } }, clientUser: { select: { phone: true } } } },
    },
  });
  const data = rows.flatMap((row) => {
    const phone = whatsappNumber(row.recipient.employeeProfile?.phone ?? row.recipient.clientUser?.phone);
    return phone ? [{ toPhone: phone, body: whatsappText(row) }] : [];
  });
  if (data.length === 0) return 0;
  return (await tx.whatsappOutbox.createMany({ data })).count;
}

// A message to someone who is not a user of the application (a customer's
// accounting contact): by email and by WhatsApp, each when it is configured
// and an address is known. Answers where it was queued.
export async function queueDirectMessage(
  tx: Tx,
  message: { email?: string | null; phone?: string | null; subject: string; body: string },
): Promise<{ email: string | null; phone: string | null }> {
  const email = emailDeliveryOn() && message.email ? message.email : null;
  const phone = whatsappDeliveryOn() ? whatsappNumber(message.phone) : null;
  if (email) await tx.emailOutbox.create({ data: { toAddress: email, subject: message.subject.slice(0, 200), body: message.body } });
  if (phone) await tx.whatsappOutbox.create({ data: { toPhone: phone, body: `*${message.subject}*\n\n${message.body}`.slice(0, 1000) } });
  return { email, phone };
}

// The request Meta expects: a template with the text as its one parameter, or
// plain text. Template parameters may not hold line breaks.
export function whatsappPayload(to: string, body: string, env: Env = process.env) {
  if (env.WHATSAPP_TEMPLATE) {
    return {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: env.WHATSAPP_TEMPLATE,
        language: { code: env.WHATSAPP_TEMPLATE_LANG || "fr" },
        components: [{ type: "body", parameters: [{ type: "text", text: body.replace(/\s*\n+\s*/g, " · ").replace(/ {4,}/g, " ") }] }],
      },
    };
  }
  return { messaging_product: "whatsapp", to, type: "text", text: { body, preview_url: true } };
}

// Sends what is waiting. Rows are claimed first, as for emails, so several
// copies of the application never send the same message twice.
export async function sendPendingWhatsapp(limit = 25): Promise<{ sent: number; failed: number }> {
  if (!whatsappDeliveryOn()) return { sent: 0, failed: 0 };
  const claimed = await prisma.$queryRaw<{ id: string; to_phone: string; body: string }[]>`
    UPDATE "whatsapp_outbox" SET "attempts" = "attempts" + 1, "next_attempt_at" = now() + ("attempts" + 1) * interval '10 minutes'
    WHERE "id" IN (
      SELECT "id" FROM "whatsapp_outbox"
      WHERE "sent_at" IS NULL AND "next_attempt_at" <= now() AND "attempts" < ${MAX_ATTEMPTS}
      ORDER BY "next_attempt_at" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING "id", "to_phone", "body"`;
  let sent = 0;
  for (const message of claimed) {
    try {
      const response = await fetch(`${API}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(whatsappPayload(message.to_phone, message.body)),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`WhatsApp answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
      await prisma.whatsappOutbox.update({ where: { id: message.id }, data: { sentAt: new Date(), lastError: null } });
      sent += 1;
    } catch (error) {
      const reason = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      await prisma.whatsappOutbox.update({ where: { id: message.id }, data: { lastError: reason } });
    }
  }
  return { sent, failed: claimed.length - sent };
}

export async function pruneSentWhatsapp(): Promise<number> {
  const removed = await prisma.whatsappOutbox.deleteMany({ where: { sentAt: { lt: new Date(Date.now() - KEEP_SENT_DAYS * 86_400_000) } } });
  return removed.count;
}
