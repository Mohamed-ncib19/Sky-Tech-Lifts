import { handOverChiefId } from "@/modules/maintenance";
import { notify } from "@/modules/notifications";
import { findProjectStepIn, handOverProjectIn, listProjectChiefIds, managesProject } from "@/modules/projects";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid } from "@/server/validation";

// Each project step is carried by one task given to the project chief. The
// chief completes it, the owner approves it, and the approval moves the
// project to the next step, whose task goes to the chief in turn (tasks.ts,
// "approve"). A project without a chief gets the task unassigned; it goes to
// the chief named later.
//
// The last step ("maintenance", the start of the monthly upkeep) ends the
// montage: the maintenance chief (the default one, or the only one) becomes
// the project's chief and receives its task. Without a maintenance chief the
// montage chief keeps the project.

const HAND_OVER_STEP = "maintenance";
const HAND_OVER_REASON = "Montage finished: the project goes to the maintenance chief.";

// Open projects only: a finished or cancelled project gets no more steps.
const OPEN_PROJECT = ["draft", "active", "on_hold"];

async function tellAssignee(tx: Tx, task: { id: string; reference: string; title: string }, assigneeId: string, projectName: string) {
  await notify(tx, {
    recipientIds: [assigneeId],
    type: "task.assigned",
    title: `New step: ${task.title}`,
    body: `${task.reference}, project ${projectName}.`,
    linkPath: `/field/tasks/${task.id}`,
    entityType: "task",
    entityId: task.id,
  });
}

// The task of the step the project stands in now: created when missing, given
// to the chief when it has nobody yet. In the caller's transaction; the caller
// has checked that the actor may act on the project. Null for a closed project.
export async function ensureStepTaskIn(tx: Tx, actorId: string, projectId: string) {
  const project = await findProjectStepIn(tx, projectId);
  if (!project || !OPEN_PROJECT.includes(project.status)) return null;
  let handedOver = false;
  if (project.stage.key === HAND_OVER_STEP) {
    const maintenanceChiefId = await handOverChiefId(tx);
    if (maintenanceChiefId) handedOver = await handOverProjectIn(tx, actorId, project, maintenanceChiefId, HAND_OVER_REASON);
  }
  const [chiefId] = await listProjectChiefIds(tx, projectId);

  const open = await tx.task.findFirst({
    where: { projectId, stageId: project.stage.id, status: { not: "completed" } },
    orderBy: { createdAt: "desc" },
  });
  if (open) {
    // At the hand-over, a step task not started yet follows the project to its new chief.
    const passes = handedOver && open.status === "assigned" && open.assigneeId !== chiefId;
    if (!passes && (open.assigneeId || !chiefId || open.status !== "todo")) return open;
    if (!chiefId) return open;
    const given = await tx.task.update({ where: { id: open.id }, data: { assigneeId: chiefId, status: "assigned" } });
    await tx.taskStatusHistory.create({
      data: {
        taskId: open.id,
        action: passes ? "reassigned" : "assigned",
        fromStatus: open.status,
        toStatus: "assigned",
        fromAssigneeId: open.assigneeId,
        toAssigneeId: chiefId,
        actorId,
      },
    });
    await tellAssignee(tx, given, chiefId, project.name);
    await writeAudit(tx, {
      actorId,
      action: "task.assigned",
      entityType: "task",
      entityId: open.id,
      projectId,
      changes: { reference: open.reference, from: open.status, to: "assigned", assigneeId: chiefId },
    });
    return given;
  }

  const task = await tx.task.create({
    data: {
      reference: await nextReference(tx, "TSK", { width: 4 }),
      projectId,
      stageId: project.stage.id,
      title: project.stage.label,
      description: project.stage.description,
      requiresApproval: true,
      createdById: actorId,
      assigneeId: chiefId ?? null,
      status: chiefId ? "assigned" : "todo",
    },
  });
  await tx.taskStatusHistory.create({ data: { taskId: task.id, action: "created", toStatus: "todo", actorId } });
  if (chiefId) {
    await tx.taskStatusHistory.create({
      data: { taskId: task.id, action: "assigned", fromStatus: "todo", toStatus: "assigned", toAssigneeId: chiefId, actorId },
    });
    await tellAssignee(tx, task, chiefId, project.name);
  }
  await writeAudit(tx, {
    actorId,
    action: "task.created",
    entityType: "task",
    entityId: task.id,
    projectId,
    changes: { reference: task.reference, projectId, assigneeId: chiefId ?? null, step: project.stage.label },
  });
  return task;
}

// The same, on its own, after a project was created, moved by hand or given a
// chief. For those who move projects or name its team (the owner, the
// administrators, a manager of this project).
export async function ensureStepTask(ctx: AccessContext, projectId: string) {
  if (!isUuid(projectId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    const allowed =
      can(ctx, "project.create") || can(ctx, "project.assign") || (can(ctx, "project.assign_own") && (await managesProject(tx, ctx, projectId)));
    if (!allowed) throw new ForbiddenError();
    return ensureStepTaskIn(tx, ctx.userId, projectId);
  });
}
