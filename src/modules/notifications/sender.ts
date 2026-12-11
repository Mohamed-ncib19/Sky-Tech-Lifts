import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { parseInput } from "@/server/validation";

// The stored mail server settings (email_config). Reading and changing them is
// system configuration: only holders of "system.settings.manage". The password
// is never read back out of this module; a blank password on save keeps the
// stored one.
//
// Note: delivery (./email.ts) still uses the SMTP_URL and MAIL_FROM of the
// server environment, not these stored settings. The settings screen says so.

function assertConfigures(ctx: AccessContext) {
  if (!can(ctx, "system.settings.manage")) throw new ForbiddenError();
}

const senderSchema = z.object({
  smtpHost: z.string().trim().min(1, "The SMTP host is required.").max(255),
  smtpPort: z.coerce.number().int("The port is a whole number.").min(1, "The port is between 1 and 65535.").max(65535, "The port is between 1 and 65535."),
  smtpUser: z.string().trim().max(255).optional(),
  smtpPass: z.string().max(255).optional(),
  mailFrom: z.string().trim().min(3, "The sender address is required.").max(255),
});

// What the settings screen shows: everything but the password, and whether one is stored.
export async function getEmailSenderSettings(ctx: AccessContext) {
  assertConfigures(ctx);
  const config = await prisma.emailConfig.findFirst({
    orderBy: { createdAt: "asc" },
    select: { smtpHost: true, smtpPort: true, smtpUser: true, smtpPass: true, mailFrom: true, updatedAt: true },
  });
  if (!config) return null;
  const { smtpPass, ...shown } = config;
  return { ...shown, hasPassword: Boolean(smtpPass) };
}

export async function saveEmailSenderSettings(ctx: AccessContext, input: z.input<typeof senderSchema>) {
  assertConfigures(ctx);
  const { smtpHost, smtpPort, smtpUser, smtpPass, mailFrom } = parseInput(senderSchema, input);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.emailConfig.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    const data = {
      smtpHost,
      smtpPort,
      smtpUser: smtpUser || null,
      mailFrom,
      // Blank keeps the stored password; a new one replaces it.
      ...(smtpPass ? { smtpPass } : existing ? {} : { smtpPass: null }),
    };
    const saved = existing
      ? await tx.emailConfig.update({ where: { id: existing.id }, data, select: { id: true } })
      : await tx.emailConfig.create({ data, select: { id: true } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: existing ? "email_sender.updated" : "email_sender.created",
      entityType: "email_config",
      entityId: saved.id,
      // The password itself is never written to the audit log.
      changes: { smtpHost, smtpPort, smtpUser: smtpUser || null, mailFrom, passwordChanged: Boolean(smtpPass) },
    });
    return saved;
  });
}
