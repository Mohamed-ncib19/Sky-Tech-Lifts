"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import {
  addElevator,
  assignToProject,
  createProject,
  endProjectAssignment,
  moveProjectToStage,
  setElevatorStatus,
} from "@/modules/projects";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, optionalNumber, text } from "../form-helpers";

// Every action re-checks the session; the services check the permission.

// Moves the project to another stage of its lifecycle (PRJ-02).
export async function moveStageAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await moveProjectToStage(session.ctx, { projectId, stageId: text(formData, "stageId"), note: optional(formData, "note") });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
  return { ok: "Project moved to its new stage." };
}

// One submission creates the project and, when asked, its customer, building
// and planned elevators. The service saves all of it in one transaction.
export async function createProjectAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const newCustomer = text(formData, "customerMode") === "new";
  const newBuilding = newCustomer || text(formData, "buildingMode") === "new";
  let project;
  try {
    project = await createProject(session.ctx, {
      name: text(formData, "name"),
      description: optional(formData, "description"),
      startDate: optionalDate(formData, "startDate"),
      expectedEndDate: optionalDate(formData, "expectedEndDate"),
      contractValue: optional(formData, "contractValue"),
      elevatorCount: optionalNumber(formData, "elevatorCount"),
      ...(newCustomer
        ? {
            newCustomer: {
              name: text(formData, "newCustomerName"),
              customerType: optional(formData, "newCustomerType"),
              city: optional(formData, "newCustomerCity"),
            },
          }
        : { customerId: optional(formData, "customerId") }),
      ...(newBuilding
        ? { newBuilding: { name: text(formData, "newBuildingName") } }
        : { buildingId: optional(formData, "buildingId") }),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/projects");
  redirect(`/admin/projects/${project.id}?created=1`);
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

export async function addTeamMemberAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await assignToProject(session.ctx, {
      projectId,
      userId: text(formData, "userId"),
      role: text(formData, "role") as never,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: "Added to the team. They have been notified." };
}

export async function removeTeamMemberAction(projectId: string, assignmentId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await endProjectAssignment(session.ctx, { assignmentId });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: "Removed from the team. Their access to this project has ended." };
}

export async function setElevatorStatusAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await setElevatorStatus(session.ctx, {
      elevatorId: text(formData, "elevatorId"),
      status: text(formData, "status") as never,
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: "Status saved." };
}
