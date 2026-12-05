import { prisma, type Tx } from "@/server/db";
import type { AccessContext } from "@/server/policy/can";
import { projectScope } from "./scope";

// What the completion workflow (src/modules/completions) needs from the owner
// of the project: its state, its chiefs, and the three status changes that only
// that workflow may make.

// The project with its elevators, if the caller sees it; null otherwise.
export function findProjectForCompletion(db: Tx | typeof prisma, ctx: AccessContext, projectId: string) {
  return db.project.findFirst({
    where: { ...projectScope(ctx), id: projectId },
    select: {
      id: true,
      name: true,
      reference: true,
      status: true,
      elevators: { orderBy: { reference: "asc" }, select: { id: true, reference: true } },
    },
  });
}

// The people who currently lead the project as chief.
export async function listProjectChiefIds(db: Tx | typeof prisma, projectId: string): Promise<string[]> {
  const rows = await db.projectAssignment.findMany({
    where: { projectId, assignmentRole: "chief", endedAt: null },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}

// The database refuses these status changes outside the completion workflow
// (trigger projects_completion_status_guard). This announces the workflow for
// the rest of the transaction.
async function insideWorkflow(tx: Tx) {
  await tx.$executeRaw`SELECT set_config('app.completion_workflow', 'on', true)`;
}

// active → pending final approval. False when the project was not active.
export async function enterFinalApprovalIn(tx: Tx, projectId: string): Promise<boolean> {
  await insideWorkflow(tx);
  const { count } = await tx.project.updateMany({
    where: { id: projectId, status: "active" },
    data: { status: "pending_final_approval" },
  });
  return count === 1;
}

// pending final approval → active (the submission was not approved).
export async function returnFromFinalApprovalIn(tx: Tx, projectId: string): Promise<boolean> {
  await insideWorkflow(tx);
  const { count } = await tx.project.updateMany({
    where: { id: projectId, status: "pending_final_approval" },
    data: { status: "active" },
  });
  return count === 1;
}

// pending final approval → completed. The elevators being installed go into service (CMP-11).
export async function completeProjectIn(tx: Tx, projectId: string): Promise<boolean> {
  await insideWorkflow(tx);
  const { count } = await tx.project.updateMany({
    where: { id: projectId, status: "pending_final_approval" },
    data: { status: "completed", completedAt: new Date() },
  });
  if (count !== 1) return false;
  await tx.elevator.updateMany({
    where: { projectId, status: "installation_in_progress" },
    data: { status: "operational" },
  });
  return true;
}
