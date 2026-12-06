// The administrative states of a project, with the words shown for them.
// The stage (where the work stands in the lifecycle) is a different fact.
export const PROJECT_STATUSES = {
  draft: "Draft",
  active: "Active",
  on_hold: "On hold",
  pending_final_approval: "Pending final approval",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;

export type ProjectStatus = keyof typeof PROJECT_STATUSES;
export const PROJECT_STATUS_KEYS = Object.keys(PROJECT_STATUSES) as [ProjectStatus, ...ProjectStatus[]];
