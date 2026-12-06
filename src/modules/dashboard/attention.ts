import { dueLabel } from "@/domain/task-order";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES } from "@/domain/maintenance-request";
import { listCompletionsToReview } from "@/modules/completions";
import { REPORT_OUTCOMES } from "@/domain/maintenance-report";
import { listMaintenanceToPlan, listReportsToValidate, listRequestsToReview } from "@/modules/maintenance";
import { listProjectsNeedingAttention } from "@/modules/projects";
import { listTasksNeedingAttention } from "@/modules/tasks";
import type { AccessContext } from "@/server/policy/can";

export type AttentionKind =
  | "maintenance_request"
  | "maintenance_report"
  | "maintenance_to_schedule"
  | "maintenance_to_assign"
  | "completion_review"
  | "task_review"
  | "task_blocked"
  | "task_unassigned"
  | "project_without_chief"
  | "project_late";

export type AttentionItem = {
  kind: AttentionKind;
  // Stable identity of the item (list key).
  key: string;
  // What to do, in a few words.
  title: string;
  // Where, and why it matters.
  detail: string;
  // The one button of the row, and where it leads.
  action: string;
  href: string;
};

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

// "Needs you": everything waiting for a decision the caller is allowed to
// take, most blocking first. A client's maintenance request comes first (an
// elevator may be stopped), then decisions colleagues wait on (a completion
// or a task to approve), then stuck work, then work and projects
// nobody holds, then late projects. This module owns no data: each group
// comes from the module that owns it, already limited to the caller's rights.
export async function getAttention(ctx: AccessContext): Promise<AttentionItem[]> {
  const [requests, reports, toPlan, completions, tasks, projects] = await Promise.all([
    listRequestsToReview(ctx),
    listReportsToValidate(ctx),
    listMaintenanceToPlan(ctx),
    listCompletionsToReview(ctx),
    listTasksNeedingAttention(ctx),
    listProjectsNeedingAttention(ctx),
  ]);
  const today = startOfToday();
  const who = (name: string | null) => name ?? "Nobody yet";

  return [
    ...requests.map((r) => ({
      kind: "maintenance_request" as const,
      key: `request:${r.id}`,
      title: `Review maintenance request: ${r.reference}`,
      detail: `${REQUEST_URGENCIES[r.urgency]} urgency. ${r.customerName}, ${r.buildingName}. ${REQUEST_CATEGORIES[r.category]}, asked for ${dayFormat.format(r.preferredDate)}.`,
      action: "Review",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...reports.map((r) => ({
      kind: "maintenance_report" as const,
      key: `report:${r.interventionId}:${r.versionNo}`,
      title: `Validate the report: ${r.reference}`,
      detail: `${r.customerName}, ${r.buildingName}. ${REPORT_OUTCOMES[r.outcome]}. Sent by ${who(r.submittedByName)}.`,
      action: "Validate",
      href: `/admin/maintenance/${r.requestId}`,
    })),
    ...toPlan.toSchedule.map((r) => ({
      kind: "maintenance_to_schedule" as const,
      key: `schedule:${r.id}`,
      title: `Set the appointment: ${r.reference}`,
      detail: `${r.customerName}, ${r.buildingName}. Approved; the client asked for ${dayFormat.format(r.preferredDate)}.`,
      action: "Schedule",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...toPlan.toAssign.map((r) => ({
      kind: "maintenance_to_assign" as const,
      key: `assign-visit:${r.visit.id}`,
      title: `Assign the visit: ${r.visit.reference}`,
      detail: `${r.customerName}, ${r.buildingName}. Appointment on ${dayFormat.format(r.visit.scheduledDate)}, nobody carries it out yet.`,
      action: "Assign",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...completions.map((c) => ({
      kind: "completion_review" as const,
      key: `completion:${c.submissionId}`,
      title: `Review final completion: ${c.projectName}`,
      detail: `Submitted by ${who(c.submittedByName)} on ${dayFormat.format(c.submittedAt)}. The project stays on hold until you decide.`,
      action: "Review",
      href: `/admin/projects/${c.projectId}/completion`,
    })),
    ...tasks.toReview.map((t) => ({
      kind: "task_review" as const,
      key: `review:${t.id}`,
      title: `Approve task: ${t.title}`,
      detail: `${t.projectName}. Done by ${who(t.assigneeName)}, waiting for approval.`,
      action: "Review",
      href: `/admin/tasks/${t.id}`,
    })),
    ...tasks.blocked.map((t) => ({
      kind: "task_blocked" as const,
      key: `blocked:${t.id}`,
      title: `Blocked: ${t.title}`,
      detail: `${t.projectName}. ${t.blockedReason ?? "No reason given."}`,
      action: "Open",
      href: `/admin/tasks/${t.id}`,
    })),
    ...tasks.unassigned.map((t) => ({
      kind: "task_unassigned" as const,
      key: `unassigned:${t.id}`,
      title: `Assign task: ${t.title}`,
      detail: `${t.projectName}. ${dueLabel(t.dueDate, today)}, nobody is working on it.`,
      action: "Assign",
      href: `/admin/tasks/${t.id}`,
    })),
    ...projects.withoutChief.map((p) => ({
      kind: "project_without_chief" as const,
      key: `chief:${p.id}`,
      title: `Assign a chief: ${p.name}`,
      detail: `${p.customerName}. Nobody leads this project on site.`,
      action: "Assign",
      href: `/admin/projects/${p.id}?tab=team`,
    })),
    ...projects.late.map((p) => ({
      kind: "project_late" as const,
      key: `late:${p.id}`,
      title: `Late: ${p.name}`,
      detail: `${dueLabel(p.expectedEndDate, today)}, expected ${p.expectedEndDate ? dayFormat.format(p.expectedEndDate) : ""}. ${p.customerName}.`,
      action: "Open",
      href: `/admin/projects/${p.id}`,
    })),
  ];
}
