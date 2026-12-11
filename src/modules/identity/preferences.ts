import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";

// What a person chooses for their own account (NTF-05).

export async function getEmailPreference(ctx: AccessContext): Promise<{ email: string; on: boolean }> {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true, emailNotifications: true } });
  if (!user) throw new NotFoundError();
  return { email: user.email, on: user.emailNotifications };
}

export async function setEmailNotifications(ctx: AccessContext, on: boolean): Promise<void> {
  await prisma.user.update({ where: { id: ctx.userId }, data: { emailNotifications: on } });
}

// WhatsApp notices go to the phone of the person's profile (employee or client).
export async function getWhatsappPreference(ctx: AccessContext): Promise<{ phone: string | null; on: boolean }> {
  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { whatsappNotifications: true, employeeProfile: { select: { phone: true } }, clientUser: { select: { phone: true } } },
  });
  if (!user) throw new NotFoundError();
  return { phone: user.employeeProfile?.phone || user.clientUser?.phone || null, on: user.whatsappNotifications };
}

export async function setWhatsappNotifications(ctx: AccessContext, on: boolean): Promise<void> {
  await prisma.user.update({ where: { id: ctx.userId }, data: { whatsappNotifications: on } });
}
