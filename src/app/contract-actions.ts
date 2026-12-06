"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { createContract, endContract, planInspection } from "@/modules/maintenance";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "./admin/form-helpers";

// Actions on maintenance contracts. Each one re-checks the session and the
// area; the services check the permission.

const ELEVATOR_FIELD = "elevator.";

export async function createContractAction(customerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const startDate = optionalDate(formData, "startDate");
  if (!startDate) return { error: "Choose the first day of the contract." };
  // One tick box per elevator, named "elevator.<id>".
  const elevatorIds = [...formData.keys()].filter((key) => key.startsWith(ELEVATOR_FIELD)).map((key) => key.slice(ELEVATOR_FIELD.length));
  if (elevatorIds.length === 0) return { error: "Choose at least one elevator." };
  let contract;
  try {
    contract = await createContract(session.ctx, {
      customerId,
      elevatorIds,
      startDate,
      endDate: optionalDate(formData, "endDate"),
      terms: optional(formData, "terms"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/contracts");
  redirect(`/admin/contracts/${contract.id}`);
}

export async function endContractAction(contractId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const reason = text(formData, "reason");
  if (!reason) return { error: "Say why the contract ends." };
  try {
    await endContract(session.ctx, { contractId, reason });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/contracts/${contractId}`);
  revalidatePath("/admin/contracts");
  return { ok: "Contract ended. It stays on record." };
}

export async function planInspectionAction(contractId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const date = optionalDate(formData, "date");
  if (!date) return { error: "Choose the day of the visit." };
  const assigneeId = optional(formData, "assigneeId");
  try {
    await planInspection(session.ctx, {
      contractId,
      elevatorId: text(formData, "elevatorId"),
      date,
      time: optional(formData, "time"),
      category: text(formData, "category") as never,
      priority: optional(formData, "priority") as never,
      instructions: optional(formData, "instructions"),
      assigneeId,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/contracts/${contractId}`);
  revalidatePath("/admin/maintenance");
  revalidatePath("/admin");
  revalidatePath("/field");
  return { ok: assigneeId ? "Visit planned and assigned. The client and the person have been told." : "Visit planned. The client has been told." };
}
