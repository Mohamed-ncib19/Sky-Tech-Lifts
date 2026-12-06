// The rules of carrying out a maintenance visit and of its report
// (docs/ARCHITECTURE.md §5.5; MEX-02..10), as pure functions: when the visit
// can start, when the report can be written and sent, who may validate it and
// what each decision does.

import type { Refusal } from "./maintenance-request";

export const REPORT_STATUSES = ["draft", "pending_validation", "approved", "rejected", "info_requested"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

// The result the person who did the work reports (MEX-04 "completion status").
export const REPORT_OUTCOMES = {
  resolved: "Problem solved",
  partially_resolved: "Partly solved",
  follow_up_required: "Another visit is needed",
} as const;
export type ReportOutcome = keyof typeof REPORT_OUTCOMES;
export const REPORT_OUTCOME_KEYS = Object.keys(REPORT_OUTCOMES) as [ReportOutcome, ...ReportOutcome[]];

export const PHOTO_PHASES = { before: "Before", during: "During", after: "After" } as const;
export type PhotoPhase = keyof typeof PHOTO_PHASES;
export const PHOTO_PHASE_KEYS = Object.keys(PHOTO_PHASES) as [PhotoPhase, ...PhotoPhase[]];

export const REPORT_DECISIONS = ["approve", "approve_with_follow_up", "reject", "request_info"] as const;
export type ReportDecision = (typeof REPORT_DECISIONS)[number];

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });
type Check = { ok: true } | Refusal;

// The visit starts once, when the person it was given to confirms it (MEX-02).
export function checkVisitStart(status: string): Check {
  if (status === "assigned") return { ok: true };
  if (status === "scheduled") return refuse("visit_not_assigned", "This visit has not been given to anyone yet.");
  return refuse("visit_already_started", "This visit has already started.");
}

// The report is written while the visit is carried out, or after it was returned.
export function checkReportEdit(status: string): Check {
  if (status === "in_progress" || status === "correction_requested") return { ok: true };
  if (status === "scheduled" || status === "assigned") return refuse("visit_not_started", "Start the visit before writing the report.");
  return refuse("report_closed", "The report has been sent. It can no longer be changed.");
}

// Sending freezes the report and hands the visit to the administration (MEX-05).
export function checkReportSubmit(facts: {
  status: string;
  workPerformed?: string | null;
  outcome?: string | null;
  startedAt: Date | null;
  endedAt: Date | null;
  now: Date;
}): Check {
  const editable = checkReportEdit(facts.status);
  if (!editable.ok) return editable;
  if (!facts.workPerformed?.trim()) return refuse("work_required", "Describe the work you performed.");
  if (!facts.outcome || !(facts.outcome in REPORT_OUTCOMES)) return refuse("outcome_required", "Choose the result of the visit.");
  if (!facts.endedAt) return refuse("end_required", "Enter when the work ended.");
  if (facts.startedAt && facts.endedAt.getTime() < facts.startedAt.getTime()) {
    return refuse("end_before_start", "The end cannot be before the start.");
  }
  if (facts.endedAt.getTime() > facts.now.getTime()) return refuse("end_in_future", "The end cannot be later than now.");
  return { ok: true };
}

// Whoever sent a report cannot validate it (MEX-10). Everything except a
// plain approval needs words: the reason, the question, or what is left to do.
export function checkReportReview(facts: {
  status: string;
  decision: ReportDecision;
  reason?: string | null;
  reviewerId: string;
  submitterId: string | null;
}): Check {
  if (facts.status !== "pending_admin_validation") return refuse("nothing_to_validate", "No report waits for validation on this visit.");
  if (facts.reviewerId === facts.submitterId) return refuse("own_report", "You cannot validate a report you sent yourself.");
  if (facts.decision !== "approve" && !facts.reason?.trim()) {
    return refuse(
      "reason_required",
      facts.decision === "approve_with_follow_up"
        ? "Say what the follow-up visit is for."
        : facts.decision === "request_info"
          ? "Write the question for the person who carried out the visit."
          : "Say why the report is returned.",
    );
  }
  return { ok: true };
}

// What a decision does to the report and to the visit (MEX-07, MEX-08). A
// follow-up is a new visit linked to this one; the request stays open for it.
export function reviewOutcome(decision: ReportDecision) {
  switch (decision) {
    case "approve":
      return { report: "approved", visit: "completed", review: "approved", followUp: false } as const;
    case "approve_with_follow_up":
      return { report: "approved", visit: "completed", review: "approved_with_follow_up", followUp: true } as const;
    case "reject":
      return { report: "rejected", visit: "correction_requested", review: "rejected", followUp: false } as const;
    case "request_info":
      return { report: "info_requested", visit: "correction_requested", review: "info_requested", followUp: false } as const;
  }
}
