import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/server/db";
import { can, type AccessContext } from "@/server/policy/can";

// Which projects the caller may see (docs/ARCHITECTURE.md §4.2): every project
// for holders of `project.view_all`, otherwise the projects they hold an
// active assignment on. The filter is part of the query, never applied after.
export function projectScope(ctx: AccessContext): Prisma.ProjectWhereInput {
  const visible: Prisma.ProjectWhereInput = { archivedAt: null };
  if (can(ctx, "project.view_all")) return visible;
  return { ...visible, assignments: { some: { userId: ctx.userId, endedAt: null } } };
}

// True when the caller holds an active "manager" assignment on the project.
// The "…_own" permissions (assign, manage tasks, review tasks) apply to these projects.
export async function managesProject(db: Tx | typeof prisma, ctx: AccessContext, projectId: string): Promise<boolean> {
  const row = await db.projectAssignment.findFirst({
    where: { projectId, userId: ctx.userId, assignmentRole: "manager", endedAt: null },
    select: { id: true },
  });
  return row !== null;
}

// ── Answers for modules that attach their own records to a project ──

// The project, if the caller sees it; null otherwise (never revealed which).
export function findVisibleProject(db: Tx | typeof prisma, ctx: AccessContext, projectId: string) {
  return db.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    select: { id: true, name: true, reference: true },
  });
}

// An elevator of that project, or null when it belongs elsewhere.
export function findProjectElevator(db: Tx | typeof prisma, projectId: string, elevatorId: string) {
  return db.elevator.findFirst({ where: { id: elevatorId, projectId }, select: { id: true, reference: true } });
}

// The people who currently manage the project.
export async function listProjectManagerIds(db: Tx | typeof prisma, projectId: string): Promise<string[]> {
  const rows = await db.projectAssignment.findMany({
    where: { projectId, assignmentRole: "manager", endedAt: null },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}
