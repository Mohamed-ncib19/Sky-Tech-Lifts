import { Token } from "./ds";

type Color = "green" | "orange" | "red" | "blue" | "gray";

// One place for the wording and colour of every status in the product.
// Colour carries meaning only: green done or healthy, orange waiting, red problem.
const STYLE: Record<string, { label: string; color: Color }> = {
  // accounts
  active: { label: "Active", color: "green" },
  invited: { label: "Invited", color: "orange" },
  deactivated: { label: "Deactivated", color: "gray" },
  // notifications
  unread: { label: "Unread", color: "blue" },
  // projects
  draft: { label: "Draft", color: "gray" },
  on_hold: { label: "On hold", color: "orange" },
  pending_final_approval: { label: "Pending final approval", color: "orange" },
  completed: { label: "Completed", color: "green" },
  cancelled: { label: "Cancelled", color: "gray" },
  delayed: { label: "Delayed", color: "red" },
  // tasks
  todo: { label: "To do", color: "gray" },
  assigned: { label: "Assigned", color: "blue" },
  in_progress: { label: "In progress", color: "blue" },
  pending_approval: { label: "Pending approval", color: "orange" },
  blocked: { label: "Blocked", color: "red" },
  rejected: { label: "Returned for correction", color: "red" },
  overdue: { label: "Overdue", color: "red" },
  // final completion submissions
  "completion.pending_review": { label: "Waiting for review", color: "orange" },
  "completion.approved": { label: "Approved", color: "green" },
  "completion.rejected": { label: "Rejected", color: "red" },
  "completion.more_photos_requested": { label: "More photos requested", color: "orange" },
  "completion.corrections_requested": { label: "Corrections requested", color: "orange" },
  "evidence.required": { label: "Required", color: "blue" },
  "evidence.optional": { label: "Optional", color: "gray" },
  "evidence.off": { label: "Not in use", color: "gray" },
  // maintenance requests, as the administration names them
  "request.pending_admin_review": { label: "Pending admin review", color: "orange" },
  "request.info_requested": { label: "Information requested", color: "orange" },
  "request.approved": { label: "Approved", color: "green" },
  "request.rejected": { label: "Rejected", color: "red" },
  "request.cancelled": { label: "Cancelled", color: "gray" },
  "request.closed": { label: "Closed", color: "gray" },
  // maintenance requests, as the client is shown them
  "client.pending_review": { label: "Pending review", color: "orange" },
  "client.info_needed": { label: "More information needed", color: "orange" },
  "client.rejected": { label: "Rejected", color: "red" },
  "client.cancelled": { label: "Cancelled", color: "gray" },
  "client.awaiting_appointment": { label: "Approved, awaiting appointment", color: "blue" },
  "client.appointment_confirmed": { label: "Appointment confirmed", color: "green" },
  "client.in_progress": { label: "In progress", color: "blue" },
  "client.completed": { label: "Completed", color: "green" },
  // maintenance visits
  "visit.scheduled": { label: "Scheduled, not assigned", color: "orange" },
  "visit.assigned": { label: "Assigned", color: "blue" },
  "visit.in_progress": { label: "In progress", color: "blue" },
  "visit.pending_admin_validation": { label: "Report to validate", color: "orange" },
  "visit.correction_requested": { label: "Report returned", color: "red" },
  "visit.completed": { label: "Completed", color: "green" },
  "visit.cancelled": { label: "Cancelled", color: "gray" },
  // versions of a visit report
  "stage.in_use": { label: "In use", color: "green" },
  "stage.off": { label: "Not in use", color: "gray" },

  "contact.main": { label: "Main contact", color: "blue" },

  "contract.upcoming": { label: "Not started", color: "blue" },
  "contract.active": { label: "Active", color: "green" },
  "contract.expired": { label: "Expired", color: "gray" },
  "contract.ended": { label: "Ended early", color: "red" },

  "report.draft": { label: "Draft", color: "gray" },
  "report.pending_validation": { label: "Waiting for validation", color: "orange" },
  "report.approved": { label: "Approved", color: "green" },
  "report.rejected": { label: "Returned", color: "red" },
  "report.info_requested": { label: "Question asked", color: "orange" },
  "urgency.low": { label: "Low urgency", color: "gray" },
  "urgency.normal": { label: "Normal urgency", color: "blue" },
  "urgency.high": { label: "High urgency", color: "orange" },
  "urgency.emergency": { label: "Emergency", color: "red" },
  // elevators
  planned: { label: "Planned", color: "gray" },
  in_procurement: { label: "In procurement", color: "blue" },
  manufacturing: { label: "Manufacturing", color: "blue" },
  ready_for_delivery: { label: "Ready for delivery", color: "blue" },
  installation_in_progress: { label: "Installation in progress", color: "orange" },
  operational: { label: "Operational", color: "green" },
  under_maintenance: { label: "Under maintenance", color: "orange" },
  out_of_service: { label: "Out of service", color: "red" },
};

export function StatusBadge({ status }: { status: string }) {
  const style = STYLE[status] ?? { label: status, color: "gray" as const };
  return <Token label={style.label} color={style.color} size="sm" />;
}
