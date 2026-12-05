const GO = "bg-go-soft text-go";
const WARN = "bg-warn-soft text-warn";
const STOP = "bg-stop-soft text-stop";
const INFO = "bg-brand-soft text-brand-dark";
const QUIET = "bg-steel-100 text-steel-600";

// One place for the wording and colour of every status in the product.
// Colour carries meaning only: green done or healthy, amber waiting, red problem.
const STYLE: Record<string, { label: string; className: string }> = {
  // accounts
  active: { label: "Active", className: GO },
  invited: { label: "Invited", className: WARN },
  deactivated: { label: "Deactivated", className: QUIET },
  // projects
  draft: { label: "Draft", className: QUIET },
  on_hold: { label: "On hold", className: WARN },
  pending_final_approval: { label: "Pending final approval", className: WARN },
  completed: { label: "Completed", className: INFO },
  cancelled: { label: "Cancelled", className: QUIET },
  delayed: { label: "Delayed", className: STOP },
  // elevators
  planned: { label: "Planned", className: QUIET },
  in_procurement: { label: "In procurement", className: INFO },
  manufacturing: { label: "Manufacturing", className: INFO },
  ready_for_delivery: { label: "Ready for delivery", className: INFO },
  installation_in_progress: { label: "Installation in progress", className: WARN },
  operational: { label: "Operational", className: GO },
  under_maintenance: { label: "Under maintenance", className: WARN },
  out_of_service: { label: "Out of service", className: STOP },
};

export function StatusBadge({ status }: { status: string }) {
  const style = STYLE[status] ?? { label: status, className: QUIET };
  return (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-sm font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}
