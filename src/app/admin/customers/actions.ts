"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createClientUser } from "@/modules/identity";
import { ValidationError } from "@/server/errors";
import type { FormState } from "@/ui/form-state";
import { failure, optional, text } from "../form-helpers";

// Every action re-checks the session; the services check the permission.

async function origin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}

// A portal account for a person of this customer (CLP-01..03).
export async function addClientUserAction(customerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let result;
  try {
    const some = text(formData, "scope") === "some";
    const buildingIds = formData.getAll("buildingIds").map(String);
    if (some && buildingIds.length === 0) throw new ValidationError("buildings_required", "Choose at least one building.");
    result = await createClientUser(session.ctx, {
      customerId,
      fullName: text(formData, "fullName"),
      email: text(formData, "email"),
      position: optional(formData, "position"),
      phone: optional(formData, "phone"),
      buildingIds: some ? buildingIds : undefined,
      access:
        text(formData, "access") === "password"
          ? { kind: "password", password: String(formData.get("password") ?? "") }
          : { kind: "invitation" },
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/customers/${customerId}`);
  if (result.invitationToken) {
    return {
      ok: `Portal account created for ${result.user.email}. Send them this invitation link. It works once and expires in 7 days.`,
      link: `${await origin()}/invite/${result.invitationToken}`,
    };
  }
  return { ok: `Portal account created for ${result.user.email}. They change the password at first sign-in.` };
}

export async function createCustomerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let customer;
  try {
    customer = await createCustomer(session.ctx, {
      name: text(formData, "name"),
      customerType: optional(formData, "customerType"),
      phone: optional(formData, "phone"),
      email: optional(formData, "email"),
      address: optional(formData, "address"),
      city: optional(formData, "city"),
      notes: optional(formData, "notes"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/customers");
  redirect(`/admin/customers/${customer.id}`);
}

export async function addBuildingAction(customerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let building;
  try {
    building = await createBuilding(session.ctx, {
      customerId,
      name: text(formData, "name"),
      address: optional(formData, "address"),
      city: optional(formData, "city"),
      contactName: optional(formData, "contactName"),
      contactPhone: optional(formData, "contactPhone"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: `${building.name} added.` };
}
