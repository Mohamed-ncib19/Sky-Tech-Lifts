import { describeActivity } from "@/domain/activity";
import { findVisibleProject, projectScope } from "@/modules/projects";
import { readAuditLines, type AuditLine } from "@/server/activity";
import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid } from "@/server/validation";

// The activity feed (P2-019): who did what, newest first. It is read from the
// audit log, which every change writes inside its own transaction, so the feed
// needs no bookkeeping of its own. This module owns no table: it decides which
// lines a person may see and puts each into words.

const shown = (line: AuditLine) => ({ id: line.id, at: line.at, actorName: line.actorName, text: describeActivity(line.action, line.recorded) });

// What was done on one project: the project itself, its team, its tasks, its
// elevators and its final completion. For anyone who sees the project.
export async function listProjectActivity(ctx: AccessContext, projectId: string, limit = 50) {
  if (!isUuid(projectId)) throw new NotFoundError();
  // The scope is part of the read too: a hidden project yields no line.
  const [project, lines] = await Promise.all([
    findVisibleProject(prisma, ctx, projectId),
    readAuditLines({ projectId, project: projectScope(ctx) }, limit),
  ]);
  if (!project) throw new NotFoundError();
  return lines.map(shown);
}

// The kinds of record each right lets a person follow in the feed.
const KINDS: [allowed: (ctx: AccessContext) => boolean, kinds: string[]][] = [
  [(ctx) => can(ctx, "customer.manage"), ["customer", "building"]],
  [(ctx) => can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review"), ["maintenance_request", "maintenance_intervention", "maintenance_contract"]],
  [(ctx) => can(ctx, "account.manage_employees"), ["user"]],
  [(ctx) => can(ctx, "completion.configure_categories"), ["completion_evidence_category"]],
  [(ctx) => can(ctx, "system.settings.manage"), ["project_stage"]],
];

// The newest lines across everything the viewer may follow: their projects
// (all of them for holders of "project.view_all") and the kinds of record
// their rights cover. A person with neither sees nothing.
export async function listRecentActivity(ctx: AccessContext, limit = 10) {
  const kinds = KINDS.filter(([allowed]) => allowed(ctx)).flatMap(([, list]) => list);
  const lines = await readAuditLines(
    { OR: [{ project: projectScope(ctx) }, ...(kinds.length > 0 ? [{ projectId: null, entityType: { in: kinds } }] : [])] },
    limit,
  );
  return lines.map((line) => ({ ...shown(line), project: line.project }));
}
