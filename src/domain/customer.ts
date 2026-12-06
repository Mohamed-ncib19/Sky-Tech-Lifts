// Rules about customers that need no database.

export type Refusal = { ok: false; code: string; message: string };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// A customer is archived only when nothing of theirs is still open: the
// record leaves the lists, and work in progress must not disappear with it.
export function checkCustomerArchive(open: { openProjects: number; openRequests: number; runningContracts: number }): { ok: true } | Refusal {
  const parts = [
    open.openProjects > 0 ? count(open.openProjects, "project that is not finished", "projects that are not finished") : null,
    open.openRequests > 0 ? count(open.openRequests, "open maintenance request", "open maintenance requests") : null,
    open.runningContracts > 0 ? count(open.runningContracts, "running maintenance contract", "running maintenance contracts") : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return { ok: true };
  const total = open.openProjects + open.openRequests + open.runningContracts;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return {
    ok: false,
    code: "customer_in_use",
    message: `This customer still has ${list}. Finish ${total === 1 ? "it" : "them"} first, then archive the customer.`,
  };
}

// Statuses in which a project or a maintenance request is still open.
export const FINISHED_PROJECT_STATUSES = ["completed", "cancelled"];
export const OPEN_REQUEST_STATUSES = ["pending_admin_review", "info_requested", "approved"];
