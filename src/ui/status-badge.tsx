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
  completed: { label: "Completed", color: "blue" },
  cancelled: { label: "Cancelled", color: "gray" },
  delayed: { label: "Delayed", color: "red" },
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
