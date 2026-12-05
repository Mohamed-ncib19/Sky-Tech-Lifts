"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/modules/identity/session";
import {
  approveTask,
  assignTask,
  blockTask,
  completeTask,
  createTask,
  rejectTask,
  reportTaskProgress,
  resumeTask,
  startTask,
  unblockTask,
} from "@/modules/tasks";
import type { FormState } from "@/ui/form-state";
import { failure, optional, optionalDate, optionalNumber, text } from "./admin/form-helpers";

// Task actions shared by the administration and the field screens. Each one
// re-checks the session; who may do what is decided by the tasks module.

function refresh(taskId: string) {
  revalidatePath(`/admin/tasks/${taskId}`);
  revalidatePath(`/field/tasks/${taskId}`);
}

export async function createTaskAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  let task;
  try {
    task = await createTask(session.ctx, {
      projectId,
      title: text(formData, "title"),
      assigneeId: optional(formData, "assigneeId"),
      dueDate: optionalDate(formData, "dueDate"),
      priority: (optional(formData, "priority") ?? "normal") as never,
      requiresApproval: formData.get("requiresApproval") === "on",
      requiredForCompletion: formData.get("requiredForCompletion") === "on",
    });
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/admin/projects/${projectId}`);
  return { ok: `Task ${task.reference} created.` };
}

export async function assignTaskAction(taskId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  try {
    await assignTask(session.ctx, { taskId, assigneeId: text(formData, "assigneeId") });
  } catch (error) {
    return failure(error);
  }
  refresh(taskId);
  return { ok: "Task assigned. The person has been notified." };
}

export async function reportProgressAction(taskId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession();
  try {
    const files = formData.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const photos = await Promise.all(
      files.map(async (file) => ({ name: file.name, bytes: Buffer.from(await file.arrayBuffer()) })),
    );
    await reportTaskProgress(session.ctx, {
      taskId,
      percentage: optionalNumber(formData, "percentage"),
      note: optional(formData, "note"),
      photos,
    });
  } catch (error) {
    return failure(error);
  }
  refresh(taskId);
  return { ok: "Progress saved." };
}

// The actions that need nothing but the click.
const SIMPLE = {
  start: { run: startTask, done: "Task started." },
  unblock: { run: unblockTask, done: "Task unblocked." },
  complete: { run: completeTask, done: "Task submitted." },
  approve: { run: approveTask, done: "Task approved." },
  resume: { run: resumeTask, done: "Work resumed." },
} as const;

export async function simpleTaskAction(taskId: string, action: keyof typeof SIMPLE): Promise<FormState> {
  const session = await requireSession();
  const step = SIMPLE[action];
  if (!step) return { error: "Unknown action." };
  try {
    await step.run(session.ctx, { taskId });
  } catch (error) {
    return failure(error);
  }
  refresh(taskId);
  return { ok: step.done };
}

// The actions that need a reason.
export async function reasonTaskAction(
  taskId: string,
  action: "block" | "reject",
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();
  try {
    const input = { taskId, reason: text(formData, "reason") };
    if (action === "block") await blockTask(session.ctx, input);
    else if (action === "reject") await rejectTask(session.ctx, input);
    else return { error: "Unknown action." };
  } catch (error) {
    return failure(error);
  }
  refresh(taskId);
  return { ok: action === "block" ? "Blocker reported." : "Task returned for correction." };
}
