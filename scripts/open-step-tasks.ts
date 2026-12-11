// Opens the task of the current step of every open project that has none,
// given to its chief (the step workflow of 2026-12-11). Run once after the
// migration 20261211140000_step_tasks, where the database is reachable:
//   ACTOR_EMAIL=<owner's email> pnpm exec tsx scripts/open-step-tasks.ts
// Safe to run again: a project whose step has a task keeps it.
import "dotenv/config";
import { loadAccessContext } from "../src/modules/identity";
import { ensureStepTask } from "../src/modules/tasks";
import { prisma } from "../src/server/db";

async function main() {
  const email = (process.env.ACTOR_EMAIL ?? "").trim().toLowerCase();
  const user = email ? await prisma.user.findUnique({ where: { email }, select: { id: true } }) : null;
  if (!user) throw new Error("Set ACTOR_EMAIL to the owner's account.");
  const ctx = await loadAccessContext(prisma, user.id);
  if (!ctx) throw new Error("This account cannot act.");
  const projects = await prisma.project.findMany({
    where: { archivedAt: null, status: { in: ["draft", "active", "on_hold"] } },
    orderBy: { reference: "asc" },
    select: { id: true, reference: true },
  });
  for (const project of projects) {
    const task = await ensureStepTask(ctx, project.id);
    console.log(`${project.reference}: ${task ? `${task.reference} ${task.title} (${task.assigneeId ? "given to the chief" : "waiting for a chief"})` : "no step"}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
