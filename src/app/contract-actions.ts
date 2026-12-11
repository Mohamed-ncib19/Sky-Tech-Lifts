"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { createContract, endContract, planInspection, setContractLead } from "@/modules/maintenance";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, text } from "./admin/form-helpers";

// Actions on maintenance contracts. Each one re-checks the session and the
// area; the services check the permission.

const ELEVATOR_FIELD = "elevator.";

export async function createContractAction(customerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const startDate = optionalDate(formData, "startDate");
  if (!startDate) return { error: await say("toast.err.contractStart") };
  // One tick box per elevator, named "elevator.<id>".
  const elevatorIds = [...formData.keys()].filter((key) => key.startsWith(ELEVATOR_FIELD)).map((key) => key.slice(ELEVATOR_FIELD.length));
  if (elevatorIds.length === 0) return { error: await say("toast.err.elevators") };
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
  if (!reason) return { error: await say("toast.err.endReason") };
  try {
    await endContract(session.ctx, { contractId, reason });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/contracts/${contractId}`);
  revalidatePath("/admin/contracts");
  return { ok: await say("toast.contractEnded") };
}

export async function planInspectionAction(contractId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const date = optionalDate(formData, "date");
  if (!date) return { error: await say("toast.err.visitDate") };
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
  return { ok: assigneeId ? await say("toast.planAssigned") : await say("toast.planned") };
}

// The maintenance chief who receives the contract's monthly visits ("none":
// no chief, the visits are planned by hand).
export async function setContractLeadAction(contractId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const leadId = text(formData, "leadId");
  try {
    await setContractLead(session.ctx, { contractId, leadId: leadId === "none" ? "" : leadId });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/contracts/${contractId}`);
  revalidatePath("/admin/contracts");
  return { ok: await say("chief.saved") };
}
