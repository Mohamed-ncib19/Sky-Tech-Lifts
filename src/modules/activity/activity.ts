import { describeActivity } from "@/domain/activity";
import { findVisibleProject, projectScope } from "@/modules/projects";
import { readAuditLines, type AuditLine } from "@/server/activity";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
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

// The kinds of record the audit log holds, for the filter of its viewer.
export const AUDIT_KINDS: Record<string, string> = {
  project: "Projects",
  task: "Tasks",
  elevator: "Elevators",
  project_completion_submission: "Final completions",
  customer: "Customers",
  user: "Accounts",
  role: "Roles",
  maintenance_request: "Maintenance requests",
  maintenance_intervention: "Maintenance visits",
  maintenance_contract: "Maintenance contracts",
  document: "Documents",
  supplier: "Suppliers",
  inventory_item: "Stock",
  purchase: "Purchases",
  invoice: "Invoices",
  expense: "Expenses",
  project_stage: "Project stages",
};

// The audit log itself (P7-003): every recorded change, newest first, by kind
// of record and by person. For holders of "audit.view".
export async function listAuditEntries(ctx: AccessContext, filter: { entityType?: string; actorId?: string; before?: Date } = {}, limit = 100) {
  if (!can(ctx, "audit.view")) throw new ForbiddenError();
  const lines = await readAuditLines(
    {
      entityType: filter.entityType && filter.entityType in AUDIT_KINDS ? filter.entityType : undefined,
      actorId: filter.actorId && isUuid(filter.actorId) ? filter.actorId : undefined,
      createdAt: filter.before ? { lt: filter.before } : undefined,
    },
    limit,
  );
  return lines.map((line) => ({ ...shown(line), action: line.action, kind: AUDIT_KINDS[line.entityType] ?? line.entityType, project: line.project }));
}
