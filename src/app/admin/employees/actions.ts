"use server";

import { say } from "@/i18n/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { RoleKey } from "@/domain/permissions";
import { CHIEF_SERVICE, SERVICE_ROLES, isService, isSpecialty } from "@/domain/services";
import { AppError } from "@/server/errors";
import { requireArea } from "@/modules/identity/session";
import {
  activateUser,
  createEmployee,
  deactivateUser,
  resetCredentials,
  setUserRoles,
  updateEmployeeProfile,
} from "@/modules/identity";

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

// The service and trade chosen in the form. The form asks for them: a person
// in a service role needs a service (a chief role gives it), and a project
// chief needs their trade. The module checks that they fit the roles.
async function placementOf(formData: FormData, roles: RoleKey[]) {
  const service = text(formData, "service");
  const specialty = text(formData, "specialty");
  const placed = { service: isService(service) ? service : null, specialty: isSpecialty(specialty) ? specialty : null };
  const headed = roles.some((role) => CHIEF_SERVICE[role]);
  if (roles.some((role) => SERVICE_ROLES.includes(role)) && !placed.service && !headed) {
    return { error: await say("acct.chooseService") };
  }
  if (roles.includes("project_chief") && !placed.specialty) return { error: await say("acct.chooseSpecialty") };
  return placed;
}

function failure(error: unknown): AccountFormState {
  if (error instanceof AppError) return { error: error.message };
  throw error;
}

export async function createEmployeeAction(_previous: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await requireArea("admin");
  const byInvitation = text(formData, "access") === "invitation";
  const roles = formData.getAll("roles").map(String) as RoleKey[];
  const placed = await placementOf(formData, roles);
  if ("error" in placed) return placed;
  let result;
  try {
    result = await createEmployee(session.ctx, {
      email: text(formData, "email"),
      username: optional(formData, "username"),
      fullName: text(formData, "fullName"),
      phone: optional(formData, "phone"),
      jobTitle: optional(formData, "jobTitle"),
      roles,
      service: placed.service ?? undefined,
      specialty: placed.specialty ?? undefined,
      access: byInvitation ? { kind: "invitation" } : { kind: "password", password: String(formData.get("password") ?? "") },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/employees");
  if (result.invitationToken) {
    return {
      ok: await say("toast.accountInvite", { email: result.user.email }),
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
  return { ok: await say("toast.profileSaved") };
}

export async function setRolesAction(
  userId: string,
  _previous: AccountFormState,
  formData: FormData,
): Promise<AccountFormState> {
  const session = await requireArea("admin");
  const roles = formData.getAll("roles").map(String) as RoleKey[];
  const placed = await placementOf(formData, roles);
  if ("error" in placed) return placed;
  try {
    await setUserRoles(session.ctx, userId, roles, placed);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/employees/${userId}`);
  return { ok: await say("toast.rolesSaved") };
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
  return { ok: active ? await say("toast.activated") : await say("toast.deactivated") };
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
  return { ok: await say("toast.tempPassword") };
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
    ok: await say("toast.resetLink"),
    link: `${await origin()}/reset/${result.resetToken}`,
  };
}
