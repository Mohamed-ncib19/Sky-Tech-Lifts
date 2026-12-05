import { describe, expect, it } from "vitest";
import { COMPLETION_DECISIONS, checkSubmission, missingEvidence, reviewEffect } from "@/domain/completion";

// The rules of final project completion (docs/ARCHITECTURE.md §5.4).

const cabin = { id: "c-cabin", label: "Cabin", perElevator: false };
const doors = { id: "c-doors", label: "Landing doors", perElevator: true };
const lifts = [
  { id: "e1", reference: "ELV-2026-0001" },
  { id: "e2", reference: "ELV-2026-0002" },
];

describe("missing evidence", () => {
  it("is empty when every required category has a photo", () => {
    expect(missingEvidence([cabin], lifts, [{ categoryId: "c-cabin" }])).toEqual([]);
  });

  it("names a required category without a photo", () => {
    expect(missingEvidence([cabin], lifts, [{ categoryId: "c-other" }])).toEqual([{ categoryId: "c-cabin", label: "Cabin" }]);
  });

  it("asks a per-elevator category for a photo of each elevator", () => {
    expect(missingEvidence([doors], lifts, [{ categoryId: "c-doors", elevatorId: "e1" }])).toEqual([
      { categoryId: "c-doors", label: "Landing doors", elevator: lifts[1] },
    ]);
    expect(
      missingEvidence([doors], lifts, [
        { categoryId: "c-doors", elevatorId: "e1" },
        { categoryId: "c-doors", elevatorId: "e2" },
      ]),
    ).toEqual([]);
  });

  it("does not count a per-elevator photo that names no elevator", () => {
    expect(missingEvidence([doors], [lifts[0]], [{ categoryId: "c-doors", elevatorId: null }])).toHaveLength(1);
  });

  it("asks a per-elevator category for one photo when the project has no elevator", () => {
    expect(missingEvidence([doors], [], [])).toEqual([{ categoryId: "c-doors", label: "Landing doors" }]);
    expect(missingEvidence([doors], [], [{ categoryId: "c-doors" }])).toEqual([]);
  });
});

describe("submitting final completion", () => {
  const ready = {
    projectStatus: "active",
    hasPendingSubmission: false,
    openRequiredTasks: [] as string[],
    photoCount: 3,
    missing: [] as ReturnType<typeof missingEvidence>,
    workConfirmed: true,
  };

  it("accepts a complete submission on an active project", () => {
    expect(checkSubmission(ready)).toEqual({ ok: true });
  });

  it("refuses a project that is not active", () => {
    for (const projectStatus of ["draft", "on_hold", "pending_final_approval", "completed", "cancelled"]) {
      expect(checkSubmission({ ...ready, projectStatus })).toMatchObject({ ok: false, code: "project_not_active" });
    }
  });

  it("refuses a second submission while one waits for review", () => {
    expect(checkSubmission({ ...ready, hasPendingSubmission: true })).toMatchObject({ ok: false, code: "already_pending" });
  });

  it("refuses while a required task is open, and names it", () => {
    const result = checkSubmission({ ...ready, openRequiredTasks: ["Install guide rails", "Wire the cabin"] });
    expect(result).toMatchObject({ ok: false, code: "required_tasks_open" });
    expect(result).toMatchObject({ message: expect.stringContaining("Install guide rails, Wire the cabin") });
  });

  it("refuses a submission without any photo", () => {
    expect(checkSubmission({ ...ready, photoCount: 0 })).toMatchObject({ ok: false, code: "photos_required" });
  });

  it("refuses while a required category has no photo, and names it with its elevator", () => {
    const result = checkSubmission({
      ...ready,
      missing: [
        { categoryId: "c-cabin", label: "Cabin" },
        { categoryId: "c-doors", label: "Landing doors", elevator: lifts[1] },
      ],
    });
    expect(result).toMatchObject({ ok: false, code: "evidence_missing" });
    expect(result).toMatchObject({ message: expect.stringContaining("Cabin; Landing doors (ELV-2026-0002)") });
  });

  it("refuses without the confirmation that the work is complete", () => {
    expect(checkSubmission({ ...ready, workConfirmed: false })).toMatchObject({ ok: false, code: "work_not_confirmed" });
  });
});

describe("reviewing a submission", () => {
  it("knows four decisions", () => {
    expect(COMPLETION_DECISIONS).toEqual(["approved", "rejected", "more_photos_requested", "corrections_requested"]);
  });

  it("completes the project on approval, with or without a comment", () => {
    expect(reviewEffect("approved")).toEqual({ ok: true, submissionStatus: "approved", projectStatus: "completed" });
    expect(reviewEffect("approved", "Clean work")).toMatchObject({ ok: true, projectStatus: "completed" });
  });

  it("returns the project to active on every other decision", () => {
    for (const decision of ["rejected", "more_photos_requested", "corrections_requested"] as const) {
      expect(reviewEffect(decision, "Door photo is blurred")).toEqual({
        ok: true,
        submissionStatus: decision,
        projectStatus: "active",
      });
    }
  });

  it("requires a reason for every decision other than approval", () => {
    for (const decision of ["rejected", "more_photos_requested", "corrections_requested"] as const) {
      expect(reviewEffect(decision)).toMatchObject({ ok: false, code: "reason_required" });
      expect(reviewEffect(decision, "   ")).toMatchObject({ ok: false, code: "reason_required" });
    }
  });
});
