// The rules of a client's maintenance request (CLP-08..13,
// docs/ARCHITECTURE.md §5.5), as pure functions: what can be chosen, which
// preferred date is accepted, and which status a client is shown.

// CLP-09, in the order the form offers them.
export const REQUEST_CATEGORIES = {
  preventive_maintenance: "Preventive maintenance",
  inspection: "Elevator inspection",
  technical_problem: "Technical problem",
  malfunction: "Elevator malfunction",
  noise_vibration: "Unusual noise or vibration",
  door_problem: "Door problem",
  other: "Other",
} as const;
export type RequestCategory = keyof typeof REQUEST_CATEGORIES;
export const REQUEST_CATEGORY_KEYS = Object.keys(REQUEST_CATEGORIES) as [RequestCategory, ...RequestCategory[]];

export const REQUEST_URGENCIES = {
  low: "Low",
  normal: "Normal",
  high: "High",
  emergency: "Emergency",
} as const;
export type RequestUrgency = keyof typeof REQUEST_URGENCIES;
export const REQUEST_URGENCY_KEYS = Object.keys(REQUEST_URGENCIES) as [RequestUrgency, ...RequestUrgency[]];

export const REQUEST_STATUSES = ["pending_admin_review", "info_requested", "approved", "rejected", "cancelled", "closed"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export type Refusal = { ok: false; code: string; message: string };

const dayNumber = (date: Date) => Math.floor(date.getTime() / 86_400_000);

// The preferred date is a wish (CLP-10), but a wish for a day that has passed
// can only be a mistake. Both dates are calendar days at UTC midnight.
export function checkPreferredDate(date: Date, today: Date): { ok: true } | Refusal {
  if (dayNumber(date) < dayNumber(today)) {
    return { ok: false, code: "preferred_date_past", message: "Choose today or a later day." };
  }
  return { ok: true };
}

// An optional time of day, "HH:MM" on a 24-hour clock. Empty means no preference.
export function parsePreferredTime(value: string | undefined | null): string | null {
  const text = value?.trim();
  if (!text) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) throw new Error("The time must look like 09:30.");
  return text;
}

export type ClientStatusKey =
  | "pending_review"
  | "info_needed"
  | "rejected"
  | "cancelled"
  | "awaiting_appointment"
  | "appointment_confirmed"
  | "in_progress"
  | "completed";

const CLIENT_LABEL: Record<ClientStatusKey, string> = {
  pending_review: "Pending review",
  info_needed: "More information needed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  awaiting_appointment: "Approved, awaiting appointment",
  appointment_confirmed: "Appointment confirmed",
  in_progress: "In progress",
  completed: "Completed",
};

// Where a request stands, as the administration filters its list (MRQ-02).
export const REQUEST_LIST_STATES = {
  pending: "Waiting for a decision",
  approved: "Approved, no appointment yet",
  scheduled: "Scheduled, nobody assigned",
  assigned: "Assigned or in progress",
  completed: "Completed",
  rejected: "Rejected",
} as const;
export type RequestListState = keyof typeof REQUEST_LIST_STATES;
export const REQUEST_LIST_STATE_KEYS = Object.keys(REQUEST_LIST_STATES) as [RequestListState, ...RequestListState[]];

// What the client is shown, computed from the request and, once a visit
// exists, from its latest intervention. The internal validation loop of the
// maintenance report is never exposed: it all reads "In progress".
export function clientStatus(state: { request: string; intervention?: string | null }): { key: ClientStatusKey; label: string } {
  const key = ((): ClientStatusKey => {
    switch (state.request) {
      case "pending_admin_review":
        return "pending_review";
      case "info_requested":
        return "info_needed";
      case "rejected":
        return "rejected";
      case "cancelled":
        return "cancelled";
      case "closed":
        return "completed";
      default:
        if (state.intervention === "scheduled" || state.intervention === "assigned") return "appointment_confirmed";
        if (state.intervention === "completed") return "completed";
        if (state.intervention) return "in_progress";
        return "awaiting_appointment";
    }
  })();
  return { key, label: CLIENT_LABEL[key] };
}

// ── Deciding on a request (docs/ARCHITECTURE.md §5.5) ──

export const REQUEST_DECISIONS = ["approve", "reject", "request_info"] as const;
export type RequestDecision = (typeof REQUEST_DECISIONS)[number];

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

// What a decision of the administration does. A request can be decided while
// it waits for review or for the client's answer (the client may have answered
// by phone); a rejection and a question need their text.
export function decideRequest(
  status: string,
  decision: RequestDecision,
  text?: string,
): { ok: true; status: "approved" | "rejected" | "info_requested" } | Refusal {
  if (status !== "pending_admin_review" && status !== "info_requested") {
    return refuse("request_already_decided", "This request has already been decided.");
  }
  if (decision === "approve") return { ok: true, status: "approved" };
  if (!text?.trim()) {
    return refuse(
      "reason_required",
      decision === "reject" ? "Say why the request is rejected. The client reads this." : "Write the question for the client.",
    );
  }
  if (decision === "reject") return { ok: true, status: "rejected" };
  if (status === "info_requested") return refuse("already_asked", "A question is already waiting for the client's answer.");
  return { ok: true, status: "info_requested" };
}

// The client answers a question: the request goes back to review.
export function clientReply(status: string, text?: string): { ok: true; status: "pending_admin_review" } | Refusal {
  if (status !== "info_requested") return refuse("nothing_to_answer", "There is no question to answer on this request.");
  if (!text?.trim()) return refuse("reply_required", "Write your answer.");
  return { ok: true, status: "pending_admin_review" };
}
