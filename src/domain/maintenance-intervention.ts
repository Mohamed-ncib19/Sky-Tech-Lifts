// The rules of a maintenance visit ("intervention") before it starts
// (docs/ARCHITECTURE.md §5.5), as pure functions: when an appointment can be
// confirmed, when it can be moved, and when the visit can be given to someone.
// The request owns the decision; the intervention owns the execution.

import type { Refusal } from "./maintenance-request";

export const INTERVENTION_STATUSES = [
  "scheduled",
  "assigned",
  "in_progress",
  "pending_admin_validation",
  "correction_requested",
  "completed",
  "cancelled",
] as const;
export type InterventionStatus = (typeof INTERVENTION_STATUSES)[number];

// A visit that is not finished: a request has at most one of them at a time.
export const OPEN_INTERVENTION_STATUSES = ["scheduled", "assigned", "in_progress", "pending_admin_validation", "correction_requested"] as const;

export const INTERVENTION_PRIORITIES = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" } as const;
export type InterventionPriority = keyof typeof INTERVENTION_PRIORITIES;
export const INTERVENTION_PRIORITY_KEYS = Object.keys(INTERVENTION_PRIORITIES) as [InterventionPriority, ...InterventionPriority[]];

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });
const dayNumber = (date: Date) => Math.floor(date.getTime() / 86_400_000);
const notStarted = (status: string) => status === "scheduled" || status === "assigned";

// Confirming an appointment creates the visit. The date is the company's
// decision and may differ from what the client asked for.
export function checkAppointment(facts: { requestStatus: string; hasOpenVisit: boolean; date: Date; today: Date }): { ok: true } | Refusal {
  if (facts.requestStatus !== "approved") {
    return refuse("request_not_approved", "Approve the request before setting the appointment.");
  }
  if (facts.hasOpenVisit) return refuse("appointment_exists", "This request already has an appointment. Change its date instead.");
  if (dayNumber(facts.date) < dayNumber(facts.today)) return refuse("appointment_past", "Choose today or a later day.");
  return { ok: true };
}

// Moving an appointment keeps the old one in the schedule history, with the reason.
export function checkReschedule(facts: {
  status: string;
  changed: boolean;
  reason?: string;
  date: Date;
  today: Date;
}): { ok: true } | Refusal {
  if (!notStarted(facts.status)) return refuse("visit_started", "The visit has started. Its date can no longer be changed.");
  if (!facts.changed) return refuse("same_appointment", "Choose a different date or time.");
  if (!facts.reason?.trim()) return refuse("reason_required", "Say why the appointment changes. The client reads this.");
  if (dayNumber(facts.date) < dayNumber(facts.today)) return refuse("appointment_past", "Choose today or a later day.");
  return { ok: true };
}

// A visit can be given to someone, or to someone else, until it starts.
export function checkAssignment(status: string): { ok: true } | Refusal {
  if (!notStarted(status)) return refuse("visit_started", "The visit has started. It can no longer be given to someone else.");
  return { ok: true };
}
