const STYLE: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-go-soft text-go" },
  invited: { label: "Invited", className: "bg-warn-soft text-graphite" },
  deactivated: { label: "Deactivated", className: "bg-steel-100 text-steel-600" },
};

export function StatusBadge({ status }: { status: string }) {
  const style = STYLE[status] ?? { label: status, className: "bg-steel-100 text-steel-600" };
  return <span className={`inline-block rounded px-2 py-0.5 text-sm font-medium ${style.className}`}>{style.label}</span>;
}
