import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canAccessArea, homeAreaFor, type Area } from "@/domain/areas";
import type { AccessContext } from "@/server/policy/can";
import { SESSION_VALID_MS, resolveSession, type ResolvedSession } from "@/server/services/auth";

const COOKIE_NAME = "elev_session";

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE_NAME)?.value;
}

// Looks the session up in the database on every request (memoised within one render),
// so a revoked session or a deactivated account stops working immediately.
export const getSession = cache(async (): Promise<ResolvedSession | null> => {
  const token = await getSessionToken();
  return token ? resolveSession(token) : null;
});

export function homePath(ctx: AccessContext): string {
  const area = homeAreaFor(ctx);
  return area ? `/${area}` : "/no-access";
}

export async function requireSession(options: { allowPendingPasswordChange?: boolean } = {}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.mustChangePassword && !options.allowPendingPasswordChange) redirect("/change-password");
  return session;
}

// Call at the top of every page and server action of an area.
export async function requireArea(area: Area) {
  const session = await requireSession();
  if (!canAccessArea(session.ctx, area)) redirect(homePath(session.ctx));
  return session;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_VALID_MS / 1000,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(COOKIE_NAME);
}
