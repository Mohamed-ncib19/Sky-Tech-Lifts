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
