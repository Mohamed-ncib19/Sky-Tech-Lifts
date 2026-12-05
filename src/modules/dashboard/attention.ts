import { dueLabel } from "@/domain/task-order";
import { listCompletionsToReview } from "@/modules/completions";
import { listProjectsNeedingAttention } from "@/modules/projects";
import { listTasksNeedingAttention } from "@/modules/tasks";
import type { AccessContext } from "@/server/policy/can";

export type AttentionKind =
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
// take, most blocking first. Decisions other people wait on come first (a
// completion or a task to approve), then stuck work, then work and projects
// nobody holds, then late projects. This module owns no data: each group
// comes from the module that owns it, already limited to the caller's rights.
export async function getAttention(ctx: AccessContext): Promise<AttentionItem[]> {
  const [completions, tasks, projects] = await Promise.all([
    listCompletionsToReview(ctx),
    listTasksNeedingAttention(ctx),
    listProjectsNeedingAttention(ctx),
  ]);
  const today = startOfToday();
  const who = (name: string | null) => name ?? "Nobody yet";

  return [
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
