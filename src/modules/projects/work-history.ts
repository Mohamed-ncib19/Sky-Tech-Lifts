import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { managesAccounts } from "@/server/policy/accounts";
import type { AccessContext } from "@/server/policy/can";

const MAX_ROWS = 50;

// The projects a person works or worked on (CHF-09): the current assignments
// by name, the past ones newest first. For people who manage accounts.
export async function summarizeProjectsOf(ctx: AccessContext, userId: string) {
  if (!managesAccounts(ctx)) throw new ForbiddenError();
  const rows = await prisma.projectAssignment.findMany({
    where: { userId },
    orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    take: MAX_ROWS,
    select: { assignmentRole: true, assignedAt: true, endedAt: true, project: { select: { id: true, name: true } } },
  });
  const shown = rows.map((row) => ({ projectId: row.project.id, projectName: row.project.name, role: row.assignmentRole, since: row.assignedAt, until: row.endedAt }));
  return {
    current: shown.filter((row) => row.until === null).sort((a, b) => a.projectName.localeCompare(b.projectName)),
    past: shown.filter((row) => row.until !== null),
  };
}
