"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/server/errors";
import { allowAttempt, clientAddress } from "@/server/rate-limit";
import {
  clearSessionCookie,
  getSessionToken,
  homePath,
  requireSession,
  setSessionCookie,
} from "@/modules/identity/session";
import {
  acceptInvitation,
  changePassword,
  login,
  logout,
  resetPasswordWithToken,
  resolveSession,
} from "@/modules/identity";

export type FormState = { error?: string } | undefined;

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const requestHeaders = await headers();
  const ip = clientAddress(requestHeaders);
  // Twenty tries per address in fifteen minutes, whatever the account.
  if (!allowAttempt(`login:${ip}`, 20, 15 * 60_000)) return { error: "Too many sign-in attempts from this network. Wait 15 minutes, then try again." };
  const result = await login({
    identifier: text(formData, "identifier"),
    password: text(formData, "password"),
    ip,
    userAgent: requestHeaders.get("user-agent") ?? undefined,
  });
  if (!result.ok) {
    return {
      error:
        result.reason === "locked"
          ? "Too many wrong attempts. Try again in 15 minutes, or ask an administrator to reset your password."
          : "The email, username or password is not correct.",
    };
  }
  await setSessionCookie(result.sessionToken);
  if (result.mustChangePassword) redirect("/change-password");
  const session = await resolveSession(result.sessionToken);
  redirect(session ? homePath(session.ctx) : "/login");
}

export async function logoutAction() {
  const token = await getSessionToken();
  if (token) await logout(token);
  await clearSessionCookie();
  redirect("/login");
}

function passwordsFrom(formData: FormData): { newPassword: string } | { error: string } {
  const newPassword = text(formData, "newPassword");
  if (newPassword !== text(formData, "confirmPassword")) return { error: "The two passwords are not the same." };
  return { newPassword };
}

export async function changePasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession({ allowPendingPasswordChange: true });
  const passwords = passwordsFrom(formData);
  if ("error" in passwords) return passwords;
  try {
    await changePassword({
      userId: session.user.id,
      currentPassword: text(formData, "currentPassword"),
      newPassword: passwords.newPassword,
      keepSessionToken: await getSessionToken(),
    });
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };
    throw error;
  }
  redirect(homePath(session.ctx));
}

async function setPasswordAndGoToLogin(
  apply: (input: { token: string; newPassword: string }) => Promise<void>,
  token: string,
  formData: FormData,
): Promise<FormState> {
  // Guessing link tokens is pointless, but each try costs a password hash.
  if (!allowAttempt(`token:${clientAddress(await headers())}`, 20, 15 * 60_000)) return { error: "Too many attempts from this network. Wait 15 minutes, then try again." };
  const passwords = passwordsFrom(formData);
  if ("error" in passwords) return passwords;
  try {
    await apply({ token, newPassword: passwords.newPassword });
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };
    throw error;
  }
  redirect("/login?ready=1");
}

export async function acceptInvitationAction(token: string, _previous: FormState, formData: FormData) {
  return setPasswordAndGoToLogin(acceptInvitation, token, formData);
}

export async function resetPasswordAction(token: string, _previous: FormState, formData: FormData) {
  return setPasswordAndGoToLogin(resetPasswordWithToken, token, formData);
}
