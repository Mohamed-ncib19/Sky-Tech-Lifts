import { describe, expect, it } from "vitest";
import { TASK_STATUSES, isOpenTaskStatus, nextTaskState, type TaskAction, type TaskStatus } from "@/domain/task-state";

// The task workflow of docs/ARCHITECTURE.md §5.3, checked transition by transition.

const assignee = { isAssignee: true, canManage: false, canReview: false };
const manager = { isAssignee: false, canManage: true, canReview: false };
const reviewer = { isAssignee: false, canManage: false, canReview: true };
const stranger = { isAssignee: false, canManage: false, canReview: false };

const task = (status: TaskStatus, requiresApproval = true) => ({ status, requiresApproval, hasAssignee: status !== "todo" });

describe("task state machine", () => {
  it("assigns an unassigned task", () => {
    expect(nextTaskState(task("todo"), "assign", manager, { assigneeId: "u1" })).toEqual({
      ok: true,
      status: "assigned",
      history: "assigned",
    });
  });

  it("reassigns from every open state back to assigned", () => {
    for (const status of ["assigned", "in_progress", "blocked", "pending_approval", "rejected"] as const) {
      expect(nextTaskState(task(status), "assign", manager, { assigneeId: "u2" })).toEqual({
        ok: true,
        status: "assigned",
        history: "reassigned",
      });
    }
  });

  it("does not reassign a completed task", () => {
    expect(nextTaskState(task("completed"), "assign", manager, { assigneeId: "u2" })).toMatchObject({
      ok: false,
      code: "invalid_transition",
    });
  });

  it("needs an assignee to assign, and the right to manage tasks", () => {
    expect(nextTaskState(task("todo"), "assign", manager, {})).toMatchObject({ ok: false, code: "assignee_required" });
    expect(nextTaskState(task("todo"), "assign", assignee, { assigneeId: "u1" })).toMatchObject({
      ok: false,
      code: "not_allowed",
    });
  });

  it("lets the assignee start, and only from assigned", () => {
    expect(nextTaskState(task("assigned"), "start", assignee)).toEqual({ ok: true, status: "in_progress", history: "started" });
    expect(nextTaskState(task("assigned"), "start", manager)).toMatchObject({ ok: false, code: "not_allowed" });
    expect(nextTaskState(task("todo"), "start", assignee)).toMatchObject({ ok: false, code: "invalid_transition" });
  });

  it("records progress without changing the status", () => {
    expect(nextTaskState(task("in_progress"), "progress", assignee, { percentage: 40 })).toEqual({
      ok: true,
      status: "in_progress",
      history: "progress_updated",
    });
    expect(nextTaskState(task("in_progress"), "progress", assignee, { note: "Rails fixed" })).toMatchObject({ ok: true });
  });

  it("refuses progress without a percentage or a note, or with 100 %", () => {
    expect(nextTaskState(task("in_progress"), "progress", assignee, {})).toMatchObject({ ok: false, code: "progress_required" });
    expect(nextTaskState(task("in_progress"), "progress", assignee, { note: "  " })).toMatchObject({
      ok: false,
      code: "progress_required",
    });
    for (const percentage of [100, -1, 12.5]) {
      expect(nextTaskState(task("in_progress"), "progress", assignee, { percentage })).toMatchObject({
        ok: false,
        code: "invalid_percentage",
      });
    }
  });

  it("blocks with a reason, by the assignee or a manager", () => {
    for (const actor of [assignee, manager]) {
      expect(nextTaskState(task("in_progress"), "block", actor, { note: "Parts missing" })).toEqual({
        ok: true,
        status: "blocked",
        history: "blocked",
      });
    }
    expect(nextTaskState(task("in_progress"), "block", assignee, { note: " " })).toMatchObject({
      ok: false,
      code: "reason_required",
    });
    expect(nextTaskState(task("in_progress"), "block", stranger, { note: "x" })).toMatchObject({ ok: false, code: "not_allowed" });
  });

  it("unblocks back to in progress", () => {
    for (const actor of [assignee, manager]) {
      expect(nextTaskState(task("blocked"), "unblock", actor)).toEqual({ ok: true, status: "in_progress", history: "unblocked" });
    }
  });

  it("completes into pending approval when approval is required", () => {
    expect(nextTaskState(task("in_progress", true), "complete", assignee)).toEqual({
      ok: true,
      status: "pending_approval",
      history: "submitted",
    });
  });

  it("completes directly when no approval is required", () => {
    expect(nextTaskState(task("in_progress", false), "complete", assignee)).toEqual({
      ok: true,
      status: "completed",
      history: "submitted",
    });
  });

  it("lets only the assignee complete", () => {
    expect(nextTaskState(task("in_progress"), "complete", manager)).toMatchObject({ ok: false, code: "not_allowed" });
  });

  it("approves a pending task", () => {
    expect(nextTaskState(task("pending_approval"), "approve", reviewer)).toEqual({
      ok: true,
      status: "completed",
      history: "approved",
    });
  });

  it("rejects a pending task only with a reason", () => {
    expect(nextTaskState(task("pending_approval"), "reject", reviewer, { note: "Photo missing" })).toEqual({
      ok: true,
      status: "rejected",
      history: "rejected",
    });
    expect(nextTaskState(task("pending_approval"), "reject", reviewer, {})).toMatchObject({ ok: false, code: "reason_required" });
  });

  it("never lets the assignee review their own task, even with the review permission", () => {
    const selfReviewer = { isAssignee: true, canManage: true, canReview: true };
    expect(nextTaskState(task("pending_approval"), "approve", selfReviewer)).toMatchObject({ ok: false, code: "self_review" });
    expect(nextTaskState(task("pending_approval"), "reject", selfReviewer, { note: "x" })).toMatchObject({
      ok: false,
      code: "self_review",
    });
  });

  it("requires the review permission to approve or reject", () => {
    expect(nextTaskState(task("pending_approval"), "approve", manager)).toMatchObject({ ok: false, code: "not_allowed" });
  });

  it("lets the assignee resume a rejected task", () => {
    expect(nextTaskState(task("rejected"), "resume", assignee)).toEqual({ ok: true, status: "in_progress", history: "resumed" });
  });

  it("refuses every transition the diagram does not draw", () => {
    const allowed: Record<Exclude<TaskAction, "assign">, TaskStatus[]> = {
      start: ["assigned"],
      progress: ["in_progress"],
      block: ["in_progress"],
      unblock: ["blocked"],
      complete: ["in_progress"],
      approve: ["pending_approval"],
      reject: ["pending_approval"],
      resume: ["rejected"],
    };
    const everyone = { isAssignee: false, canManage: true, canReview: true };
    const self = { isAssignee: true, canManage: false, canReview: false };
    for (const [action, from] of Object.entries(allowed) as [Exclude<TaskAction, "assign">, TaskStatus[]][]) {
      for (const status of TASK_STATUSES) {
        if (from.includes(status)) continue;
        for (const actor of [everyone, self]) {
          const result = nextTaskState(task(status), action, actor, { note: "reason", percentage: 10 });
          expect(result, `${action} from ${status}`).toMatchObject({ ok: false, code: "invalid_transition" });
        }
      }
    }
  });

  it("calls every status open except completed", () => {
    expect(TASK_STATUSES.filter(isOpenTaskStatus)).toEqual([
      "todo",
      "assigned",
      "in_progress",
      "pending_approval",
      "blocked",
      "rejected",
    ]);
  });
});
