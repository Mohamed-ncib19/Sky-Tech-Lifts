"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/server/auth/session";
import { addElevator, createProject } from "@/server/services/projects";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, optionalNumber, text } from "../form-helpers";

// Every action re-checks the session; the services check the permission.

export async function createProjectAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let project;
  try {
    project = await createProject(session.ctx, {
      name: text(formData, "name"),
      description: optional(formData, "description"),
      customerId: text(formData, "customerId"),
      buildingId: text(formData, "buildingId"),
      startDate: optionalDate(formData, "startDate"),
      expectedEndDate: optionalDate(formData, "expectedEndDate"),
      contractValue: optional(formData, "contractValue"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/projects");
  redirect(`/admin/projects/${project.id}`);
}

export async function addElevatorAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let elevator;
  try {
    elevator = await addElevator(session.ctx, {
      projectId,
      elevatorType: optional(formData, "elevatorType"),
      manufacturer: optional(formData, "manufacturer"),
      model: optional(formData, "model"),
      serialNumber: optional(formData, "serialNumber"),
      capacityKg: optionalNumber(formData, "capacityKg"),
      floorsServed: optionalNumber(formData, "floorsServed"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: `Elevator ${elevator.reference} added.` };
}
