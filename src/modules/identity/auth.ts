import { hashPassword, verifyPassword } from "./password";
import { generateToken, hashToken } from "./tokens";
import { prisma } from "@/server/db";
import { ValidationError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { accessContextSelect, toAccessContext } from "./context";
import { passwordSchema } from "./accounts";
import { writeAudit } from "@/server/audit";

export const SESSION_VALID_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;

// Verified against when the account does not exist, so that an unknown account
// and a wrong password take the same time to answer.
let dummyHash: Promise<string> | undefined;
function burnTime(password: string) {
  dummyHash ??= hashPassword("placeholder-password-for-timing");
  return dummyHash.then((hash) => verifyPassword(password, hash));
}

function validatedPassword(password: string): string {
  const result = passwordSchema.safeParse(password);
  if (!result.success) throw new ValidationError("invalid_input", result.error.issues[0].message);
  return result.data;
}

export type LoginResult =
  | { ok: true; sessionToken: string; mustChangePassword: boolean }
  | { ok: false; reason: "invalid_credentials" | "locked" };

export async function login(input: {
  identifier: string;
  password: string;
  ip?: string;
  userAgent?: string;
}): Promise<LoginResult> {
  const identifier = input.identifier.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: identifier }, { username: identifier }] },
    include: { clientUser: { select: { customer: { select: { archivedAt: true } } } } },
  });

  // The people of an archived customer are refused like an unknown account.
  if (!user || user.status !== "active" || !user.passwordHash || user.clientUser?.customer.archivedAt) {
    await burnTime(input.password);
    return { ok: false, reason: "invalid_credentials" };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: "locked" };

  if (!(await verifyPassword(input.password, user.passwordHash))) {
    const failures = user.failedLoginCount + 1;
    const lock = failures >= MAX_FAILED_LOGINS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: lock ? 0 : failures,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : user.lockedUntil,
      },
    });
    return { ok: false, reason: "invalid_credentials" };
  }

  const token = generateToken();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    }),
    prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: token.hash,
        expiresAt: new Date(Date.now() + SESSION_VALID_MS),
        ip: input.ip,
        userAgent: input.userAgent,
      },
    }),
  ]);
  return { ok: true, sessionToken: token.raw, mustChangePassword: user.mustChangePassword };
}

export type ResolvedSession = {
  ctx: AccessContext;
  user: { id: string; email: string; fullName: string; mustChangePassword: boolean };
};

// Every request goes through here: a session is honoured only while it is not
// revoked, not expired, and its user is still active.
export async function resolveSession(sessionToken: string): Promise<ResolvedSession | null> {
  // One statement for the session, the person and their permissions: this runs
  // on every page and every action. Only the columns used are read.
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(sessionToken) },
    select: {
      revokedAt: true,
      expiresAt: true,
      user: {
        select: { ...accessContextSelect, email: true, mustChangePassword: true, employeeProfile: { select: { fullName: true } } },
      },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;

  const ctx = toAccessContext(session.user);
  if (!ctx) return null;

  return {
    ctx,
    user: {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.employeeProfile?.fullName ?? session.user.clientUser?.fullName ?? session.user.email,
      mustChangePassword: session.user.mustChangePassword,
    },
  };
}

export async function logout(sessionToken: string): Promise<void> {
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(sessionToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  // The session making the change stays logged in; all others end.
  keepSessionToken?: string;
}): Promise<void> {
  const newPassword = validatedPassword(input.newPassword);
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user?.passwordHash || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new ValidationError("wrong_current_password", "The current password is not correct.");
  }
  const passwordHash = await hashPassword(newPassword);
  const keepHash = input.keepSessionToken ? hashToken(input.keepSessionToken) : undefined;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null, ...(keepHash ? { tokenHash: { not: keepHash } } : {}) },
      data: { revokedAt: new Date() },
    });
    await writeAudit(tx, { actorId: user.id, action: "account.password_changed", entityType: "user", entityId: user.id });
  });
}

// Consumes a single-use token and sets the password it authorizes.
async function setPasswordWithToken(
  purpose: "invitation" | "password_reset",
  input: { token: string; newPassword: string },
): Promise<void> {
  const newPassword = validatedPassword(input.newPassword);
  const invalid = () => new ValidationError("invalid_token", "This link is not valid any more.");

  const token = await prisma.accountToken.findUnique({ where: { tokenHash: hashToken(input.token) } });
  if (!token || token.purpose !== purpose || token.usedAt || token.expiresAt <= new Date()) throw invalid();
  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    // Guarded update: of two simultaneous uses of the same link, only one succeeds.
    const consumed = await tx.accountToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) throw invalid();

    const user = await tx.user.findUniqueOrThrow({ where: { id: token.userId } });
    if (user.status === "deactivated") throw invalid();

    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, status: "active", mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
    });
    await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, {
      actorId: user.id,
      action: purpose === "invitation" ? "account.invitation_accepted" : "account.password_reset",
      entityType: "user",
      entityId: user.id,
    });
  });
}

export function acceptInvitation(input: { token: string; newPassword: string }): Promise<void> {
  return setPasswordWithToken("invitation", input);
}

export function resetPasswordWithToken(input: { token: string; newPassword: string }): Promise<void> {
  return setPasswordWithToken("password_reset", input);
}
