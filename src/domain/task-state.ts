// The task workflow (docs/ARCHITECTURE.md §5.3) as a pure function: given a
// task, an action, who is acting and what they supplied, it answers the next
// status and the history entry to write, or why the action is refused.
// No database, no clock: every rule here is unit-tested.

export const TASK_STATUSES = [
  "todo",
  "assigned",
  "in_progress",
  "pending_approval",
  "blocked",
  "completed",
  "rejected",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type TaskAction = "assign" | "start" | "progress" | "block" | "unblock" | "complete" | "approve" | "reject" | "resume";

export type TaskHistoryAction =
  | "created"
  | "assigned"
  | "reassigned"
  | "started"
  | "progress_updated"
  | "blocked"
  | "unblocked"
  | "submitted"
  | "approved"
  | "rejected"
  | "resumed"
  | "edited";

// Who is acting, relative to this task.
export type TaskActor = {
  isAssignee: boolean;
  canManage: boolean; // may create and assign tasks on this project
  canReview: boolean; // may approve or reject tasks on this project
};

export type TaskActionInput = { assigneeId?: string; note?: string; percentage?: number };

export type TaskTransition =
  | { ok: true; status: TaskStatus; history: TaskHistoryAction }
  | { ok: false; code: TaskRefusal; message: string };

export type TaskRefusal =
  | "invalid_transition"
  | "not_allowed"
  | "self_review"
  | "assignee_required"
  | "reason_required"
  | "progress_required"
  | "invalid_percentage";

export function isOpenTaskStatus(status: TaskStatus): boolean {
  return status !== "completed";
}

const FROM: Record<Exclude<TaskAction, "assign">, TaskStatus> = {
  start: "assigned",
  progress: "in_progress",
  block: "in_progress",
  unblock: "blocked",
  complete: "in_progress",
  approve: "pending_approval",
  reject: "pending_approval",
  resume: "rejected",
};

const refuse = (code: TaskRefusal, message: string): TaskTransition => ({ ok: false, code, message });
const go = (status: TaskStatus, history: TaskHistoryAction): TaskTransition => ({ ok: true, status, history });
const filled = (text: string | undefined) => Boolean(text && text.trim());

export function nextTaskState(
  task: { status: TaskStatus; requiresApproval: boolean; hasAssignee: boolean },
  action: TaskAction,
  actor: TaskActor,
  input: TaskActionInput = {},
): TaskTransition {
  if (action === "assign") {
    if (!isOpenTaskStatus(task.status)) return refuse("invalid_transition", "A completed task cannot be reassigned.");
    if (!actor.canManage) return refuse("not_allowed", "You may not assign tasks on this project.");
    if (!input.assigneeId) return refuse("assignee_required", "Choose who the task is assigned to.");
    return go("assigned", task.hasAssignee ? "reassigned" : "assigned");
  }

  if (task.status !== FROM[action]) {
    return refuse("invalid_transition", "This action is not possible in the task's current status.");
  }

  switch (action) {
    case "start":
      if (!actor.isAssignee) return refuse("not_allowed", "Only the person the task is assigned to can start it.");
      return go("in_progress", "started");

    case "progress": {
      if (!actor.isAssignee) return refuse("not_allowed", "Only the person the task is assigned to can report progress.");
      const { percentage } = input;
      if (percentage === undefined && !filled(input.note)) {
        return refuse("progress_required", "Give a percentage, a note, or both.");
      }
      if (percentage !== undefined && (!Number.isInteger(percentage) || percentage < 0 || percentage > 99)) {
        return refuse("invalid_percentage", "The percentage is a whole number from 0 to 99. A task reaches 100 when it is completed.");
      }
      return go("in_progress", "progress_updated");
    }

    case "block":
      if (!actor.isAssignee && !actor.canManage) return refuse("not_allowed", "You may not block this task.");
      if (!filled(input.note)) return refuse("reason_required", "Say why the task is blocked.");
      return go("blocked", "blocked");

    case "unblock":
      if (!actor.isAssignee && !actor.canManage) return refuse("not_allowed", "You may not unblock this task.");
      return go("in_progress", "unblocked");

    case "complete":
      if (!actor.isAssignee) return refuse("not_allowed", "Only the person the task is assigned to can complete it.");
      return go(task.requiresApproval ? "pending_approval" : "completed", "submitted");

    case "approve":
    case "reject":
      // Separation of duties (TSK-08) comes before the permission: holding the
      // right to review never covers one's own work.
      if (actor.isAssignee) return refuse("self_review", "You cannot review a task assigned to you.");
      if (!actor.canReview) return refuse("not_allowed", "You may not review tasks on this project.");
      if (action === "reject" && !filled(input.note)) return refuse("reason_required", "Say what has to be corrected.");
      return action === "approve" ? go("completed", "approved") : go("rejected", "rejected");

    case "resume":
      if (!actor.isAssignee) return refuse("not_allowed", "Only the person the task is assigned to can resume it.");
      return go("in_progress", "resumed");
  }
}
