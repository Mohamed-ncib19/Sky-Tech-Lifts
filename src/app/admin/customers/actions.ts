"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/server/auth/session";
import { createBuilding, createCustomer } from "@/server/services/customers";
import type { FormState } from "@/ui/form-state";
import { failure, optional, text } from "../form-helpers";

// Every action re-checks the session; the services check the permission.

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
