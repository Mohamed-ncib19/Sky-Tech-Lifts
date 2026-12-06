// Which open screens a change concerns (docs/DECISIONS.md D-020). A change is
// announced with the kind of record that changed; a screen re-reads its data
// only when that kind can appear on it. Without this, every save would make
// every open screen ask the server again.
//
// When in doubt the screen re-reads: a screen or a kind of record that is not
// listed here is treated as concerned. A new screen is therefore correct from
// the start, and is listed here to make it cheaper.

// A request shows the contracts that cover its elevator; a contract shows the visits planned under it.
const MAINTENANCE = ["maintenance_request", "maintenance_intervention", "maintenance_contract"];
const PROJECT_WORK = ["project", "task", "elevator", "project_completion_submission", "completion_evidence_category", "project_stage"];

// The kinds of record each screen shows, by the start of its address. The
// longest matching start wins.
const SCREENS: [prefix: string, kinds: readonly string[]][] = [
  ["/admin/maintenance", MAINTENANCE],
  ["/admin/contracts", [...MAINTENANCE, "customer", "elevator"]],
  ["/admin/elevators", [...MAINTENANCE, "elevator"]],
  ["/admin/projects", PROJECT_WORK],
  ["/admin/tasks", ["task", "project"]],
  ["/admin/customers", ["customer", "building", "elevator", "project", "user"]],
  ["/admin/employees", ["user", "project", "task"]],
  ["/admin/settings", ["completion_evidence_category", "project_stage"]],
  ["/admin/notifications", []],
  ["/field/interventions", MAINTENANCE],
  ["/field/projects", PROJECT_WORK],
  ["/field/tasks", ["task", "project"]],
  ["/field/notifications", []],
  ["/portal/requests", [...MAINTENANCE, "building", "elevator"]],
  ["/portal/buildings", [...MAINTENANCE, "building", "elevator"]],
  ["/portal/elevators", [...MAINTENANCE, "building", "elevator"]],
  ["/portal/notifications", []],
];

// The home screen of each area gathers work of several kinds.
const HOMES: Record<string, readonly string[]> = {
  "/admin": [...MAINTENANCE, ...PROJECT_WORK, "customer", "building", "user"],
  "/field": [...MAINTENANCE, "project", "task", "project_completion_submission"],
  "/portal": [...MAINTENANCE, "building", "elevator"],
};

const KNOWN = new Set([...SCREENS.flatMap(([, kinds]) => kinds), ...Object.values(HOMES).flat()]);

export function screenShows(pathname: string, entity: string): boolean {
  if (!KNOWN.has(entity)) return true;
  const path = pathname.replace(/\/+$/, "") || "/";
  const home = HOMES[path];
  if (home) return home.includes(entity);
  const screen = SCREENS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return screen ? screen[1].includes(entity) : true;
}
