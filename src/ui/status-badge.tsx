"use client";

import { statusLabel } from "@/i18n/dictionaries";
import { usePreferences } from "@/i18n/client";
import type { Locale } from "@/i18n/types";
import { Token } from "./ds";

type Color = "green" | "orange" | "red" | "blue" | "gray";

// One place for the colour of every status in the product.
// Colour carries meaning only: green done or healthy, orange waiting, red problem.
const COLOR: Record<string, Color> = {
  // accounts
  active: "green",
  invited: "orange",
  deactivated: "gray",
  // notifications
  unread: "blue",
  // projects
  draft: "gray",
  on_hold: "orange",
  pending_final_approval: "orange",
  completed: "green",
  cancelled: "gray",
  delayed: "red",
  // invoices, expenses and stock
  "invoice.draft": "gray",
  "invoice.issued": "blue",
  "invoice.partly_paid": "orange",
  "invoice.overdue": "red",
  "invoice.paid": "green",
  "invoice.cancelled": "gray",
  "quote.draft": "gray",
  "quote.sent": "blue",
  "quote.expired": "orange",
  "quote.accepted": "green",
  "quote.declined": "red",
  "quote.cancelled": "gray",
  "expense.unpaid": "orange",
  "stock.low": "red",
  "stock.ok": "green",
  "milestone.done": "green",
  "milestone.late": "red",
  "milestone.open": "gray",
  // tasks
  todo: "gray",
  assigned: "blue",
  in_progress: "blue",
  pending_approval: "orange",
  blocked: "red",
  rejected: "red",
  overdue: "red",
  // final completion submissions
  "completion.pending_review": "orange",
  "completion.approved": "green",
  "completion.rejected": "red",
  "completion.more_photos_requested": "orange",
  "completion.corrections_requested": "orange",
  "evidence.required": "blue",
  "evidence.optional": "gray",
  "evidence.off": "gray",
  // maintenance requests, as the administration names them
  "request.pending_admin_review": "orange",
  "request.info_requested": "orange",
  "request.approved": "green",
  "request.rejected": "red",
  "request.cancelled": "gray",
  "request.closed": "gray",
  // maintenance requests, as the client is shown them
  "client.pending_review": "orange",
  "client.info_needed": "orange",
  "client.rejected": "red",
  "client.cancelled": "gray",
  "client.awaiting_appointment": "blue",
  "client.appointment_confirmed": "green",
  "client.in_progress": "blue",
  "client.completed": "green",
  // maintenance visits
  "visit.scheduled": "orange",
  "visit.assigned": "blue",
  "visit.in_progress": "blue",
  "visit.pending_admin_validation": "orange",
  "visit.correction_requested": "red",
  "visit.completed": "green",
  "visit.cancelled": "gray",
  // versions of a visit report
  "stage.in_use": "green",
  "stage.off": "gray",

  "contact.main": "blue",

  "contract.upcoming": "blue",
  "contract.active": "green",
  "contract.expired": "gray",
  "contract.ended": "red",

  "report.draft": "gray",
  "report.pending_validation": "orange",
  "report.approved": "green",
  "report.rejected": "red",
  "report.info_requested": "orange",
  "urgency.low": "gray",
  "urgency.normal": "blue",
  "urgency.high": "orange",
  "urgency.emergency": "red",
  // elevators
  planned: "gray",
  in_procurement: "blue",
  manufacturing: "blue",
  ready_for_delivery: "blue",
  installation_in_progress: "orange",
  operational: "green",
  under_maintenance: "orange",
  out_of_service: "red",
};

export function StatusBadge({ status, locale }: { status: string; locale?: Locale }) {
  const prefs = usePreferences();
  const activeLocale = locale ?? prefs.locale;
  const color = COLOR[status] ?? "gray";
  return <Token label={statusLabel(status, activeLocale)} color={color} size="sm" />;
}
