"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { RoleKey } from "@/domain/permissions";
import { AppError } from "@/server/errors";
import { requireArea } from "@/server/auth/session";
import {
  activateUser,
  createEmployee,
  deactivateUser,
  resetCredentials,
  setUserRoles,
  updateEmployeeProfile,
} from "@/server/services/accounts";

// Every action re-checks the session; the services check the permission.
export type AccountFormState = { error?: string; ok?: string; link?: string } | undefined;

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const optional = (formData: FormData, name: string) => text(formData, name) || undefined;

async function origin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

function failure(error: unknown): AccountFormState {
  if (error instanceof AppError) return { error: error.message };
  throw error;
}

export async function createEmployeeAction(_previous: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await requireArea("admin");
  const byInvitation = text(formData, "access") === "invitation";
  let result;
  try {
    result = await createEmployee(session.ctx, {
      email: text(formData, "email"),
      username: optional(formData, "username"),
      fullName: text(formData, "fullName"),
      phone: optional(formData, "phone"),
      jobTitle: optional(formData, "jobTitle"),
      roles: formData.getAll("roles").map(String) as RoleKey[],
      access: byInvitation ? { kind: "invitation" } : { kind: "password", password: String(formData.get("password") ?? "") },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/employees");
  if (result.invitationToken) {
    return {
      ok: `Account created for ${result.user.email}. Send this invitation link to them. It works once and expires in 7 days.`,
      link: `${await origin()}/invite/${result.invitationToken}`,
    };
  }
  redirect(`/admin/employees/${result.user.id}?created=1`);
}

export async function updateProfileAction(
  userId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const session = await requireArea("admin");
  try {
    await updateEmployeeProfile(session.ctx, userId, {
      fullName: text(formData, "fullName"),
      phone: text(formData, "phone"),
      jobTitle: text(formData, "jobTitle"),
      employeeCode: optional(formData, "employeeCode"),
      qualifications: text(formData, "qualifications"),
      notes: text(formData, "notes"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/employees/${userId}`);
  return { ok: "Profile saved." };
}

export async function setRolesAction(
  userId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const session = await requireArea("admin");
  try {
    await setUserRoles(session.ctx, userId, formData.getAll("roles").map(String) as RoleKey[]);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/employees/${userId}`);
  return { ok: "Roles saved." };
}

export async function setActiveAction(
  userId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const session = await requireArea("admin");
  const active = formData.get("active") === "true";
  try {
    if (active) await activateUser(session.ctx, userId);
    else await deactivateUser(session.ctx, userId);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/employees/${userId}`);
  return { ok: active ? "Account activated." : "Account deactivated. All of this person's sessions have ended." };
}

export async function temporaryPasswordAction(
  userId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const session = await requireArea("admin");
  try {
    await resetCredentials(session.ctx, userId, {
      kind: "temporary_password",
      password: String(formData.get("password") ?? ""),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/employees/${userId}`);
  return { ok: "Temporary password set. They must choose their own at the next sign-in." };
}

export async function resetLinkAction(userId: string): Promise<AccountFormState> {
  const session = await requireArea("admin");
  let result;
  try {
    result = await resetCredentials(session.ctx, userId, { kind: "reset_link" });
  } catch (error) {
    return failure(error);
  }
  return {
    ok: "Send this reset link to them. It works once and expires in 24 hours.",
    link: `${await origin()}/reset/${result.resetToken}`,
  };
}
