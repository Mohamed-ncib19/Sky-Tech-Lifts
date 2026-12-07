import { dueLabel } from "@/domain/task-order";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES } from "@/domain/maintenance-request";
import { categoryLabel } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/types";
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

const dayFormatEn = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const dayFormatFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });
const startOfToday = () => new Date(new Date().toISOString().slice(0, 10));

const URGENCY_FR: Record<string, string> = { low: "Faible", normal: "Normale", high: "Haute", emergency: "Urgence absolue" };
const OUTCOME_FR: Record<string, string> = {
  resolved: "Problème résolu",
  partially_resolved: "Résolu partiellement",
  temporary_fix: "Dépannage provisoire",
  unresolved: "Non résolu",
  needs_parts: "Pièces nécessaires",
  follow_up_needed: "Suivi nécessaire",
};

// "Needs you": everything waiting for a decision the caller is allowed to
// take, most blocking first.
export async function getAttention(ctx: AccessContext, locale: Locale = "en"): Promise<AttentionItem[]> {
  const [requests, reports, toPlan, completions, tasks, projects] = await Promise.all([
    listRequestsToReview(ctx),
    listReportsToValidate(ctx),
    listMaintenanceToPlan(ctx),
    listCompletionsToReview(ctx),
    listTasksNeedingAttention(ctx),
    listProjectsNeedingAttention(ctx),
  ]);
  const today = startOfToday();
  const fr = locale === "fr";
  const fmt = fr ? dayFormatFr : dayFormatEn;
  const who = (name: string | null) => name ?? (fr ? "Non assigné" : "Unassigned");

  return [
    ...requests.map((r) => ({
      kind: "maintenance_request" as const,
      key: `request:${r.id}`,
      title: fr ? `Examiner la demande : ${r.reference}` : `Review maintenance request: ${r.reference}`,
      detail: fr
        ? `Urgence ${URGENCY_FR[r.urgency] ?? r.urgency}. ${r.customerName}, ${r.buildingName}. ${categoryLabel(r.category, "fr")}, souhaitée pour le ${fmt.format(r.preferredDate)}.`
        : `${REQUEST_URGENCIES[r.urgency]} urgency. ${r.customerName}, ${r.buildingName}. ${REQUEST_CATEGORIES[r.category]}, asked for ${fmt.format(r.preferredDate)}.`,
      action: fr ? "Examiner" : "Review",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...reports.map((r) => ({
      kind: "maintenance_report" as const,
      key: `report:${r.interventionId}:${r.versionNo}`,
      title: fr ? `Valider le rapport : ${r.reference}` : `Validate the report: ${r.reference}`,
      detail: fr
        ? `${r.customerName}, ${r.buildingName}. ${OUTCOME_FR[r.outcome] ?? REPORT_OUTCOMES[r.outcome]}. Envoyé par ${who(r.submittedByName)}.`
        : `${r.customerName}, ${r.buildingName}. ${REPORT_OUTCOMES[r.outcome]}. Sent by ${who(r.submittedByName)}.`,
      action: fr ? "Valider" : "Validate",
      href: `/admin/maintenance/${r.requestId}`,
    })),
    ...toPlan.toSchedule.map((r) => ({
      kind: "maintenance_to_schedule" as const,
      key: `schedule:${r.id}`,
      title: fr ? `Fixer le rendez-vous : ${r.reference}` : `Set the appointment: ${r.reference}`,
      detail: fr
        ? `${r.customerName}, ${r.buildingName}. Approuvée ; date souhaitée : ${fmt.format(r.preferredDate)}.`
        : `${r.customerName}, ${r.buildingName}. Approved; the client asked for ${fmt.format(r.preferredDate)}.`,
      action: fr ? "Planifier" : "Schedule",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...toPlan.toAssign.map((r) => ({
      kind: "maintenance_to_assign" as const,
      key: `assign-visit:${r.visit.id}`,
      title: fr ? `Assigner la visite : ${r.visit.reference}` : `Assign the visit: ${r.visit.reference}`,
      detail: fr
        ? `${r.customerName}, ${r.buildingName}. Rendez-vous le ${fmt.format(r.visit.scheduledDate)}, aucun technicien assigné.`
        : `${r.customerName}, ${r.buildingName}. Appointment on ${fmt.format(r.visit.scheduledDate)}, unassigned.`,
      action: fr ? "Assigner" : "Assign",
      href: `/admin/maintenance/${r.id}`,
    })),
    ...completions.map((c) => ({
      kind: "completion_review" as const,
      key: `completion:${c.submissionId}`,
      title: fr ? `Valider la réception finale : ${c.projectName}` : `Review final completion: ${c.projectName}`,
      detail: fr
        ? `Soumise par ${who(c.submittedByName)} le ${fmt.format(c.submittedAt)}. En attente de votre décision.`
        : `Submitted by ${who(c.submittedByName)} on ${fmt.format(c.submittedAt)}. Waiting for your decision.`,
      action: fr ? "Examiner" : "Review",
      href: `/admin/projects/${c.projectId}/completion`,
    })),
    ...tasks.toReview.map((t) => ({
      kind: "task_review" as const,
      key: `review:${t.id}`,
      title: fr ? `Approuver la tâche : ${t.title}` : `Approve task: ${t.title}`,
      detail: fr
        ? `${t.projectName}. Terminée par ${who(t.assigneeName)}, en attente de validation.`
        : `${t.projectName}. Done by ${who(t.assigneeName)}, waiting for approval.`,
      action: fr ? "Vérifier" : "Review",
      href: `/admin/tasks/${t.id}`,
    })),
    ...tasks.blocked.map((t) => ({
      kind: "task_blocked" as const,
      key: `blocked:${t.id}`,
      title: fr ? `Bloquée : ${t.title}` : `Blocked: ${t.title}`,
      detail: `${t.projectName}. ${t.blockedReason ?? (fr ? "Aucune raison précisée." : "No reason given.")}`,
      action: fr ? "Ouvrir" : "Open",
      href: `/admin/tasks/${t.id}`,
    })),
    ...tasks.unassigned.map((t) => ({
      kind: "task_unassigned" as const,
      key: `unassigned:${t.id}`,
      title: fr ? `Assigner la tâche : ${t.title}` : `Assign task: ${t.title}`,
      detail: fr
        ? `${t.projectName}. ${dueLabel(t.dueDate, today, "fr")}, aucun intervenant.`
        : `${t.projectName}. ${dueLabel(t.dueDate, today)}, unassigned.`,
      action: fr ? "Assigner" : "Assign",
      href: `/admin/tasks/${t.id}`,
    })),
    ...projects.withoutChief.map((p) => ({
      kind: "project_without_chief" as const,
      key: `chief:${p.id}`,
      title: fr ? `Assigner un chef : ${p.name}` : `Assign a chief: ${p.name}`,
      detail: fr
        ? `${p.customerName}. Aucun chef de chantier assigné.`
        : `${p.customerName}. No site chief assigned yet.`,
      action: fr ? "Assigner" : "Assign",
      href: `/admin/projects/${p.id}?tab=team`,
    })),
    ...projects.late.map((p) => ({
      kind: "project_late" as const,
      key: `late:${p.id}`,
      title: fr ? `En retard : ${p.name}` : `Late: ${p.name}`,
      detail: fr
        ? `${dueLabel(p.expectedEndDate, today, "fr")}, fin prévue le ${p.expectedEndDate ? fmt.format(p.expectedEndDate) : ""}. ${p.customerName}.`
        : `${dueLabel(p.expectedEndDate, today)}, expected ${p.expectedEndDate ? fmt.format(p.expectedEndDate) : ""}. ${p.customerName}.`,
      action: fr ? "Ouvrir" : "Open",
      href: `/admin/projects/${p.id}`,
    })),
  ];
}
