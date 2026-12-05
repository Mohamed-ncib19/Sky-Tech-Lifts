import { describe, expect, it } from "vitest";
import { dueLabel, groupMyTasks, type MyTask } from "@/domain/task-order";

// What a person in the field should look at first (personal dashboard, CHF-11..13).

const TODAY = new Date("2026-12-05");
const day = (offset: number) => new Date(TODAY.getTime() + offset * 86_400_000);
const task = (id: string, status: MyTask["status"], dueDate: Date | null = null): MyTask => ({
  id,
  status,
  dueDate,
  overdue: dueDate !== null && dueDate < TODAY && status !== "completed",
});

describe("ordering my tasks", () => {
  it("puts corrections first, then late work, then work in hand, then work to start", () => {
    const groups = groupMyTasks([
      task("start-later", "assigned", day(9)),
      task("in-hand", "in_progress", day(3)),
      task("start-late", "assigned", day(-2)),
      task("returned", "rejected", day(5)),
      task("start-soon", "assigned", day(1)),
    ]);
    expect(groups.now.map((item) => item.id)).toEqual(["returned", "start-late", "in-hand", "start-soon", "start-later"]);
    expect(groups.next?.id).toBe("returned");
  });

  it("keeps blocked and waiting tasks apart: nothing can be done on them right now", () => {
    const groups = groupMyTasks([
      task("blocked", "blocked", day(2)),
      task("waiting", "pending_approval", day(-1)),
      task("in-hand", "in_progress"),
    ]);
    expect(groups.now.map((item) => item.id)).toEqual(["in-hand"]);
    expect(groups.blocked.map((item) => item.id)).toEqual(["blocked"]);
    expect(groups.waiting.map((item) => item.id)).toEqual(["waiting"]);
  });

  it("leaves completed tasks out and has no next task when nothing can be done", () => {
    const groups = groupMyTasks([task("done", "completed", day(-3)), task("waiting", "pending_approval")]);
    expect(groups.now).toEqual([]);
    expect(groups.next).toBeNull();
  });

  it("orders tasks without a due date after dated ones of the same kind", () => {
    const groups = groupMyTasks([task("no-date", "assigned"), task("dated", "assigned", day(4))]);
    expect(groups.now.map((item) => item.id)).toEqual(["dated", "no-date"]);
  });
});

describe("due date in words", () => {
  it("says how far the date is, from today", () => {
    expect(dueLabel(null, TODAY)).toBe("No due date");
    expect(dueLabel(day(0), TODAY)).toBe("Due today");
    expect(dueLabel(day(1), TODAY)).toBe("Due tomorrow");
    expect(dueLabel(day(6), TODAY)).toBe("Due in 6 days");
    expect(dueLabel(day(-1), TODAY)).toBe("1 day late");
    expect(dueLabel(day(-4), TODAY)).toBe("4 days late");
  });

  it("gives the date itself beyond two weeks", () => {
    expect(dueLabel(day(40), TODAY)).toBe("Due 14 Jan 2027");
  });
});
