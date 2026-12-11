import { z } from "zod";
import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { findAssignableUser, listActiveUserIdsWithRole } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { managesProject, projectScope } from "./scope";

// Who works on a project (docs/ARCHITECTURE.md §5.2). A row is never edited to
// change the person: ending it and creating a new one keeps the history.

export const ASSIGNMENT_ROLES = ["chief", "manager", "technician"] as const;
export type AssignmentRole = (typeof ASSIGNMENT_ROLES)[number];

const assignSchema = z.object({
  projectId: z.string().refine(isUuid, "Unknown project."),
  userId: z.string().refine(isUuid, "Choose a person."),
  role: z.enum(ASSIGNMENT_ROLES, { error: "Choose a role on the project: chief, manager or technician." }),
});
const reason = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => value || undefined);
const endSchema = z.object({ assignmentId: z.string().refine(isUuid, "Unknown assignment."), reason });
const replaceSchema = endSchema.extend({ userId: z.string().refine(isUuid, "Choose a person.") });

export type AssignInput = z.input<typeof assignSchema>;

export async function mayAssign(db: Tx | typeof prisma, ctx: AccessContext, projectId: string): Promise<boolean> {
  if (can(ctx, "project.assign")) return true;
  return can(ctx, "project.assign_own") && (await managesProject(db, ctx, projectId));
}

// The project if the caller sees it and may change its team.
async function projectForAssigning(tx: Tx, ctx: AccessContext, projectId: string) {
  const project = await tx.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    select: { id: true, name: true, reference: true },
  });
  if (!project) throw new NotFoundError();
  if (!(await mayAssign(tx, ctx, project.id))) throw new ForbiddenError("You may not change the team of this project.");
  return project;
}

// The elevators of the project, one line each: the installation depends on
// the type, and the serial number identifies the equipment delivered.
const LISTED = 10;
async function elevatorsToInstall(tx: Tx, projectId: string) {
  const elevators = await tx.elevator.findMany({
    where: { projectId },
    orderBy: { reference: "asc" },
    select: { reference: true, elevatorType: true, serialNumber: true },
  });
  if (elevators.length === 0) return null;
  const lines = elevators
    .slice(0, LISTED)
    .map((e) => `- ${e.reference}: ${elevatorTypeLabel(e.elevatorType, "en") ?? "type not given"}, serial number ${e.serialNumber ?? "not given yet"}`);
  if (elevators.length > LISTED) lines.push(`- and ${elevators.length - LISTED} more on the project page`);
  return [`Elevators to install (${elevators.length}):`, ...lines].join("\n");
}

async function addAssignment(
  tx: Tx,
  ctx: Pick<AccessContext, "userId">,
  project: { id: string; name: string; reference: string },
  userId: string,
  role: AssignmentRole,
) {
  const person = await findAssignableUser(tx, userId);
  if (!person) throw new ValidationError("user_not_assignable", "Only an active employee can be assigned to a project.");
  const existing = await tx.projectAssignment.findFirst({
    where: { projectId: project.id, userId, assignmentRole: role, endedAt: null },
    select: { id: true },
  });
  if (existing) {
    throw new ValidationError("already_assigned", `${person.fullName} already has this role on the project.`);
  }
  const assignment = await tx.projectAssignment.create({
    data: { projectId: project.id, userId, assignmentRole: role, assignedById: ctx.userId },
  });
  await notify(tx, {
    recipientIds: [userId],
    type: "project.assigned",
    title: `You are assigned to ${project.name}`,
    body: [`Project ${project.reference}, as ${role}.`, await elevatorsToInstall(tx, project.id)].filter(Boolean).join("\n"),
    linkPath: `/field/projects/${project.id}`,
    entityType: "project",
    entityId: project.id,
  });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "project.assignment_added",
    entityType: "project",
    entityId: project.id,
    projectId: project.id,
    changes: { userId, role },
  });
  return assignment;
}

async function endAssignment(tx: Tx, ctx: AccessContext, assignmentId: string, endReason: string | undefined) {
  const assignment = await tx.projectAssignment.findFirst({ where: { id: assignmentId, endedAt: null } });
  if (!assignment) throw new NotFoundError();
  const project = await projectForAssigning(tx, ctx, assignment.projectId);
  await tx.projectAssignment.update({
    where: { id: assignment.id },
    data: { endedAt: new Date(), endedById: ctx.userId, endReason },
  });
  await writeAudit(tx, {
    actorId: ctx.userId,
    action: "project.assignment_ended",
    entityType: "project",
    entityId: project.id,
    projectId: project.id,
    changes: { userId: assignment.userId, role: assignment.assignmentRole, reason: endReason ?? null },
  });
  return { assignment, project };
}

// The montage chief chosen when the project is created: an active project
// chief, made chief of the project in the creation's transaction.
export async function appointChiefIn(
  tx: Tx,
  ctx: AccessContext,
  project: { id: string; name: string; reference: string },
  userId: string,
) {
  if (!(await listActiveUserIdsWithRole(tx, "project_chief")).includes(userId)) {
    throw new ValidationError("chief_not_allowed", "Choose an active project chief.");
  }
  return addAssignment(tx, ctx, project, userId, "chief");
}

// The end of the montage: the maintenance chief becomes the chief of the
// project and the chiefs before them leave it, with the reason in their
// assignment. Nothing changes when they already lead it alone. In the
// caller's transaction; the caller has checked that the actor may move the
// project. True when the team changed.
export async function handOverProjectIn(
  tx: Tx,
  actorId: string,
  project: { id: string; name: string; reference: string },
  toUserId: string,
  endReason: string,
) {
  const chiefs = await tx.projectAssignment.findMany({
    where: { projectId: project.id, assignmentRole: "chief", endedAt: null },
    select: { id: true, userId: true },
  });
  const leaving = chiefs.filter((chief) => chief.userId !== toUserId);
  const staying = chiefs.length > leaving.length;
  if (staying && leaving.length === 0) return false;
  for (const chief of leaving) {
    await tx.projectAssignment.update({
      where: { id: chief.id },
      data: { endedAt: new Date(), endedById: actorId, endReason },
    });
    await writeAudit(tx, {
      actorId,
      action: "project.assignment_ended",
      entityType: "project",
      entityId: project.id,
      projectId: project.id,
      changes: { userId: chief.userId, role: "chief", reason: endReason },
    });
  }
  if (!staying) await addAssignment(tx, { userId: actorId }, project, toUserId, "chief");
  return true;
}

export async function assignToProject(ctx: AccessContext, input: AssignInput) {
  const data = parseInput(assignSchema, input);
  return prisma.$transaction(async (tx) => {
    const project = await projectForAssigning(tx, ctx, data.projectId);
    return addAssignment(tx, ctx, project, data.userId, data.role);
  });
}

export async function endProjectAssignment(ctx: AccessContext, input: z.input<typeof endSchema>) {
  const data = parseInput(endSchema, input);
  await prisma.$transaction((tx) => endAssignment(tx, ctx, data.assignmentId, data.reason));
}

// Reassignment: the current row ends and a new one starts for the other
// person in the same role, together or not at all.
export async function replaceProjectAssignment(ctx: AccessContext, input: z.input<typeof replaceSchema>) {
  const data = parseInput(replaceSchema, input);
  return prisma.$transaction(async (tx) => {
    const { assignment, project } = await endAssignment(tx, ctx, data.assignmentId, data.reason);
    if (assignment.userId === data.userId) {
      throw new ValidationError("same_person", "Choose a different person to take over.");
    }
    return addAssignment(tx, ctx, project, data.userId, assignment.assignmentRole as AssignmentRole);
  });
}

const person = { select: { employeeProfile: { select: { fullName: true, jobTitle: true } } } } as const;

// The current team and the people who left it, for a project the caller already sees.
export async function listTeam(projectId: string) {
  const rows = await prisma.projectAssignment.findMany({
    where: { projectId },
    orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
    include: { user: person },
  });
  const shape = (row: (typeof rows)[number]) => ({
    id: row.id,
    userId: row.userId,
    fullName: row.user.employeeProfile?.fullName ?? "Unknown",
    jobTitle: row.user.employeeProfile?.jobTitle ?? null,
    role: row.assignmentRole as AssignmentRole,
    assignedAt: row.assignedAt,
    endedAt: row.endedAt,
    endReason: row.endReason,
  });
  return {
    team: rows.filter((row) => row.endedAt === null).map(shape),
    pastTeam: rows.filter((row) => row.endedAt !== null).map(shape),
  };
}
