"use server";

import type { ElevatorType } from "@/domain/elevator-types";
import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { startProjectMaintenance } from "@/modules/maintenance";
import { ensureStepTask } from "@/modules/tasks";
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

// The task of the project's current step, given to its chief. Should this
// fail, what was just saved stands; the step task is opened at the next move
// or the next chief named.
async function openStepTask(ctx: Parameters<typeof ensureStepTask>[0], projectId: string) {
  try {
    await ensureStepTask(ctx, projectId);
  } catch (error) {
    console.error("[steps] opening the step task of the project failed", error);
  }
}

// Moves the project to another stage of its lifecycle (PRJ-02).
export async function moveStageAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await moveProjectToStage(session.ctx, { projectId, stageId: text(formData, "stageId"), note: optional(formData, "note") });
  } catch (error) {
    return failure(error);
  }
  await openStepTask(session.ctx, projectId);
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
  // Moved to "maintenance": the project's maintenance contract is opened and
  // given to the maintenance chief. Should this fail, the stage move stands
  // and the hourly job opens the contract.
  let contract: Awaited<ReturnType<typeof startProjectMaintenance>> = null;
  try {
    contract = await startProjectMaintenance(session.ctx, projectId);
  } catch (error) {
    console.error("[maintenance] opening the contract of the project failed", error);
  }
  if (contract) {
    revalidatePath("/admin/contracts");
    return { ok: await say(contract.leadId ? "chief.toastContractGiven" : "chief.toastContractNoChief", { reference: contract.reference }) };
  }
  return { ok: await say("toast.stageMoved") };
}

// The elevator lines of the new-project form: "elevator.<n>.<field>". A line
// left without a type is an error the module reports, not a line dropped,
// unless the whole line is empty.
function plannedElevators(formData: FormData) {
  const positions = new Set<number>();
  for (const key of formData.keys()) {
    const match = /^elevator\.(\d+)\./.exec(key);
    if (match) positions.add(Number(match[1]));
  }
  const rows = [...positions]
    .sort((a, b) => a - b)
    .map((n) => ({
      elevatorType: text(formData, `elevator.${n}.type`) as ElevatorType,
      serialNumber: optional(formData, `elevator.${n}.serialNumber`),
      manufacturer: optional(formData, `elevator.${n}.manufacturer`),
      model: optional(formData, `elevator.${n}.model`),
      unitPrice: optional(formData, `elevator.${n}.unitPrice`),
    }))
    .filter((row) => row.elevatorType || row.serialNumber || row.manufacturer || row.model || row.unitPrice);
  return rows.length > 0 ? rows : undefined;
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
      elevators: plannedElevators(formData),
      chiefId: optional(formData, "chiefId"),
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
  await openStepTask(session.ctx, project.id);
  revalidatePath("/admin/projects");
  redirect(`/admin/projects/${project.id}?created=1`);
}

export async function addElevatorAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  let elevator;
  try {
    elevator = await addElevator(session.ctx, {
      projectId,
      // Checked against the list by the module.
      elevatorType: optional(formData, "elevatorType") as ElevatorType | undefined,
      manufacturer: optional(formData, "manufacturer"),
      model: optional(formData, "model"),
      serialNumber: optional(formData, "serialNumber"),
      unitPrice: optional(formData, "unitPrice"),
      capacityKg: optionalNumber(formData, "capacityKg"),
      floorsServed: optionalNumber(formData, "floorsServed"),
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.elevatorAdded", { reference: elevator.reference }) };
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
  // A new chief takes the step that waits for one.
  if (text(formData, "role") === "chief") await openStepTask(session.ctx, projectId);
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.teamAdded") };
}

export async function removeTeamMemberAction(projectId: string, assignmentId: string): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await endProjectAssignment(session.ctx, { assignmentId });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: await say("toast.teamRemoved") };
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
  return { ok: await say("toast.statusSaved") };
}
