import { describe, expect, it } from "vitest";
import { checkReportEdit, checkReportReview, checkReportSubmit, checkVisitStart, reviewOutcome } from "@/domain/maintenance-report";

// Rules of carrying out a maintenance visit and of its report
// (docs/ARCHITECTURE.md §5.5; MEX-02..10), as pure functions.

describe("starting the visit (MEX-02)", () => {
  it("is possible once, when the visit is assigned", () => {
    expect(checkVisitStart("assigned")).toEqual({ ok: true });
  });

  it("refuses a visit nobody was given, and one that has already started or ended", () => {
    expect(checkVisitStart("scheduled")).toMatchObject({ ok: false, code: "visit_not_assigned" });
    for (const status of ["in_progress", "pending_admin_validation", "correction_requested", "completed", "cancelled"]) {
      expect(checkVisitStart(status)).toMatchObject({ ok: false, code: "visit_already_started" });
    }
  });
});

describe("writing the report (MEX-03, MEX-09)", () => {
  it("is possible while the visit is in progress or was returned for correction", () => {
    expect(checkReportEdit("in_progress")).toEqual({ ok: true });
    expect(checkReportEdit("correction_requested")).toEqual({ ok: true });
  });

  it("refuses before the start and after the report was sent", () => {
    for (const status of ["scheduled", "assigned"]) {
      expect(checkReportEdit(status)).toMatchObject({ ok: false, code: "visit_not_started" });
    }
    for (const status of ["pending_admin_validation", "completed", "cancelled"]) {
      expect(checkReportEdit(status)).toMatchObject({ ok: false, code: "report_closed" });
    }
  });
});

describe("sending the report (MEX-04, MEX-05)", () => {
  const startedAt = new Date("2026-12-14T09:00:00Z");
  const base = {
    status: "in_progress",
    workPerformed: "Replaced the door operator belt.",
    outcome: "resolved",
    startedAt,
    endedAt: new Date("2026-12-14T10:30:00Z"),
    now: new Date("2026-12-14T11:00:00Z"),
  };

  it("needs the work performed, the result and an end time after the start", () => {
    expect(checkReportSubmit(base)).toEqual({ ok: true });
    expect(checkReportSubmit({ ...base, status: "correction_requested" })).toEqual({ ok: true });
  });

  it("refuses a report without the work performed or without a result", () => {
    expect(checkReportSubmit({ ...base, workPerformed: "   " })).toMatchObject({ ok: false, code: "work_required" });
    expect(checkReportSubmit({ ...base, outcome: null })).toMatchObject({ ok: false, code: "outcome_required" });
    expect(checkReportSubmit({ ...base, outcome: "fine" })).toMatchObject({ ok: false, code: "outcome_required" });
  });

  it("refuses an end time that is missing, before the start, or still to come", () => {
    expect(checkReportSubmit({ ...base, endedAt: null })).toMatchObject({ ok: false, code: "end_required" });
    expect(checkReportSubmit({ ...base, endedAt: new Date("2026-12-14T08:59:00Z") })).toMatchObject({ ok: false, code: "end_before_start" });
    expect(checkReportSubmit({ ...base, endedAt: new Date("2026-12-14T11:30:00Z") })).toMatchObject({ ok: false, code: "end_in_future" });
  });

  it("refuses when the visit is not being carried out", () => {
    expect(checkReportSubmit({ ...base, status: "assigned" })).toMatchObject({ ok: false, code: "visit_not_started" });
    expect(checkReportSubmit({ ...base, status: "pending_admin_validation" })).toMatchObject({ ok: false, code: "report_closed" });
  });
});

describe("validating the report (MEX-06, MEX-10)", () => {
  const base = { status: "pending_admin_validation", reviewerId: "admin", submitterId: "chief" };

  it("accepts each decision on a report that waits, from someone who did not write it", () => {
    expect(checkReportReview({ ...base, decision: "approve" })).toEqual({ ok: true });
    expect(checkReportReview({ ...base, decision: "approve_with_follow_up", reason: "Replace the motor next month." })).toEqual({ ok: true });
    expect(checkReportReview({ ...base, decision: "reject", reason: "The photos are missing." })).toEqual({ ok: true });
    expect(checkReportReview({ ...base, decision: "request_info", reason: "Which part number?" })).toEqual({ ok: true });
  });

  it("refuses the person who sent the report", () => {
    expect(checkReportReview({ ...base, reviewerId: "chief", decision: "approve" })).toMatchObject({ ok: false, code: "own_report" });
  });

  it("refuses when no report waits", () => {
    for (const status of ["assigned", "in_progress", "correction_requested", "completed"]) {
      expect(checkReportReview({ ...base, status, decision: "approve" })).toMatchObject({ ok: false, code: "nothing_to_validate" });
    }
  });

  it("needs a reason for everything except a plain approval", () => {
    for (const decision of ["approve_with_follow_up", "reject", "request_info"] as const) {
      expect(checkReportReview({ ...base, decision, reason: "  " })).toMatchObject({ ok: false, code: "reason_required" });
    }
  });
});

describe("what a decision does (MEX-07, MEX-08)", () => {
  it("an approval completes the visit; with a follow-up, the request stays open", () => {
    expect(reviewOutcome("approve")).toEqual({ report: "approved", visit: "completed", review: "approved", followUp: false });
    expect(reviewOutcome("approve_with_follow_up")).toEqual({
      report: "approved",
      visit: "completed",
      review: "approved_with_follow_up",
      followUp: true,
    });
  });

  it("a rejection or a question returns the visit to the person who carried it out", () => {
    expect(reviewOutcome("reject")).toEqual({ report: "rejected", visit: "correction_requested", review: "rejected", followUp: false });
    expect(reviewOutcome("request_info")).toEqual({
      report: "info_requested",
      visit: "correction_requested",
      review: "info_requested",
      followUp: false,
    });
  });
});
