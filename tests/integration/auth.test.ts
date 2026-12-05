import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { ValidationError } from "@/server/errors";
import {
  acceptInvitation,
  changePassword,
  login,
  logout,
  resolveSession,
  resetPasswordWithToken,
} from "@/server/services/auth";
import { createEmployee, resetCredentials } from "@/server/services/accounts";
import { TEST_PASSWORD, actor, createUser } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function loginOk(identifier: string, password = TEST_PASSWORD) {
  const result = await login({ identifier, password });
  if (!result.ok) throw new Error(`login failed: ${result.reason}`);
  return result;
}

describe("login", () => {
  it("returns a session for the right email and password", async () => {
    const user = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const result = await loginOk("chief@example.test");
    const session = await resolveSession(result.sessionToken);
    expect(session?.user.id).toBe(user.id);
  });

  it("accepts the email in any letter case", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    expect((await login({ identifier: "Chief@Example.TEST", password: TEST_PASSWORD })).ok).toBe(true);
  });

  it("accepts the username instead of the email", async () => {
    await createUser({ roles: ["project_chief"], username: "chief.one" });
    expect((await login({ identifier: "chief.one", password: TEST_PASSWORD })).ok).toBe(true);
  });

  it("gives the session the permissions of the user's role", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const { sessionToken } = await loginOk("chief@example.test");
    const session = await resolveSession(sessionToken);
    expect(session?.ctx.permissions.has("completion.submit")).toBe(true);
    expect(session?.ctx.permissions.has("completion.review")).toBe(false);
  });

  it("rejects a wrong password", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    expect(await login({ identifier: "chief@example.test", password: "wrong-password-1" })).toEqual({
      ok: false,
      reason: "invalid_credentials",
    });
  });

  it("gives the same answer for an unknown account as for a wrong password", async () => {
    expect(await login({ identifier: "nobody@example.test", password: TEST_PASSWORD })).toEqual({
      ok: false,
      reason: "invalid_credentials",
    });
  });

  it("rejects a deactivated account", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test", status: "deactivated" });
    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(false);
  });

  it("stores only a hash of the session token", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const { sessionToken } = await loginOk("chief@example.test");
    const sessions = await prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].tokenHash).not.toBe(sessionToken);
  });

  it("reports that the password must be changed when the flag is set", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test", mustChangePassword: true });
    expect((await loginOk("chief@example.test")).mustChangePassword).toBe(true);
  });
});

describe("login lockout", () => {
  it("locks the account after five wrong passwords, even for the right password", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    for (let i = 0; i < 5; i++) await login({ identifier: "chief@example.test", password: "wrong-password-1" });
    expect(await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).toEqual({
      ok: false,
      reason: "locked",
    });
  });

  it("unlocks after the lock period has passed", async () => {
    const user = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    for (let i = 0; i < 5; i++) await login({ identifier: "chief@example.test", password: "wrong-password-1" });
    await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(true);
  });

  it("forgets earlier failures after a successful login", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    for (let i = 0; i < 4; i++) await login({ identifier: "chief@example.test", password: "wrong-password-1" });
    await loginOk("chief@example.test");
    await login({ identifier: "chief@example.test", password: "wrong-password-1" });
    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(true);
  });
});

describe("resolveSession", () => {
  it("returns nothing for an unknown token", async () => {
    expect(await resolveSession("not-a-real-token")).toBeNull();
  });

  it("returns nothing after logout", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const { sessionToken } = await loginOk("chief@example.test");
    await logout(sessionToken);
    expect(await resolveSession(sessionToken)).toBeNull();
  });

  it("returns nothing for an expired session", async () => {
    await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const { sessionToken } = await loginOk("chief@example.test");
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await resolveSession(sessionToken)).toBeNull();
  });
});

describe("changePassword", () => {
  it("replaces the password and clears the must-change flag", async () => {
    const user = await createUser({ roles: ["project_chief"], email: "chief@example.test", mustChangePassword: true });
    await changePassword({ userId: user.id, currentPassword: TEST_PASSWORD, newPassword: "A-brand-new-password-1" });

    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(false);
    const result = await loginOk("chief@example.test", "A-brand-new-password-1");
    expect(result.mustChangePassword).toBe(false);
  });

  it("refuses when the current password is wrong", async () => {
    const user = await createUser({ roles: ["project_chief"] });
    await expect(
      changePassword({ userId: user.id, currentPassword: "wrong-password-1", newPassword: "A-brand-new-password-1" }),
    ).rejects.toMatchObject({ code: "wrong_current_password" });
  });

  it("refuses a new password shorter than ten characters", async () => {
    const user = await createUser({ roles: ["project_chief"] });
    await expect(
      changePassword({ userId: user.id, currentPassword: TEST_PASSWORD, newPassword: "short" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("ends the user's other sessions", async () => {
    const user = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const other = await loginOk("chief@example.test");
    await changePassword({ userId: user.id, currentPassword: TEST_PASSWORD, newPassword: "A-brand-new-password-1" });
    expect(await resolveSession(other.sessionToken)).toBeNull();
  });
});

describe("changePassword from a logged-in session", () => {
  it("keeps the session that made the change", async () => {
    const user = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const current = await loginOk("chief@example.test");
    await changePassword({
      userId: user.id,
      currentPassword: TEST_PASSWORD,
      newPassword: "A-brand-new-password-1",
      keepSessionToken: current.sessionToken,
    });
    expect(await resolveSession(current.sessionToken)).not.toBeNull();
  });
});

describe("invitation", () => {
  async function inviteChief() {
    const admin = await actor("admin");
    return createEmployee(admin.ctx, {
      email: "invited@example.test",
      fullName: "Invited Chief",
      roles: ["project_chief"],
      access: { kind: "invitation" },
    });
  }

  it("cannot log in before accepting the invitation", async () => {
    await inviteChief();
    expect((await login({ identifier: "invited@example.test", password: TEST_PASSWORD })).ok).toBe(false);
  });

  it("activates the account with the chosen password", async () => {
    const { invitationToken } = await inviteChief();
    await acceptInvitation({ token: invitationToken!, newPassword: "My-own-password-42" });
    const result = await loginOk("invited@example.test", "My-own-password-42");
    expect(result.mustChangePassword).toBe(false);
  });

  it("works only once", async () => {
    const { invitationToken } = await inviteChief();
    await acceptInvitation({ token: invitationToken!, newPassword: "My-own-password-42" });
    await expect(
      acceptInvitation({ token: invitationToken!, newPassword: "Another-password-43" }),
    ).rejects.toMatchObject({ code: "invalid_token" });
  });

  it("is refused after it expires", async () => {
    const { invitationToken } = await inviteChief();
    await prisma.accountToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(
      acceptInvitation({ token: invitationToken!, newPassword: "My-own-password-42" }),
    ).rejects.toMatchObject({ code: "invalid_token" });
  });

  it("cannot be used as a password reset token", async () => {
    const { invitationToken } = await inviteChief();
    await expect(
      resetPasswordWithToken({ token: invitationToken!, newPassword: "My-own-password-42" }),
    ).rejects.toMatchObject({ code: "invalid_token" });
  });
});

describe("password reset link", () => {
  it("lets the user choose a new password with the link issued by an admin", async () => {
    const admin = await actor("admin");
    const chief = await createUser({ roles: ["project_chief"], email: "chief@example.test" });
    const { resetToken } = await resetCredentials(admin.ctx, chief.id, { kind: "reset_link" });

    await resetPasswordWithToken({ token: resetToken!, newPassword: "Chosen-after-reset-9" });

    expect((await login({ identifier: "chief@example.test", password: "Chosen-after-reset-9" })).ok).toBe(true);
    expect((await login({ identifier: "chief@example.test", password: TEST_PASSWORD })).ok).toBe(false);
  });
});
