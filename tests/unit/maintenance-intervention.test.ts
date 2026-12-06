import { describe, expect, it } from "vitest";
import { checkAppointment, checkAssignment, checkReschedule } from "@/domain/maintenance-intervention";

// Rules of a maintenance visit before it starts (docs/ARCHITECTURE.md §5.5):
// when an appointment can be confirmed, moved, and given to someone.

const today = new Date("2026-12-06");
const later = new Date("2026-12-15");

describe("confirming the appointment (MRQ-08)", () => {
  it("needs an approved request without an open visit, and a day that has not passed", () => {
    expect(checkAppointment({ requestStatus: "approved", hasOpenVisit: false, date: later, today })).toEqual({ ok: true });
    expect(checkAppointment({ requestStatus: "approved", hasOpenVisit: false, date: today, today })).toEqual({ ok: true });
  });

  it("refuses a request that is not approved", () => {
    for (const requestStatus of ["pending_admin_review", "info_requested", "rejected", "cancelled", "closed"]) {
      expect(checkAppointment({ requestStatus, hasOpenVisit: false, date: later, today })).toMatchObject({
        ok: false,
        code: "request_not_approved",
      });
    }
  });

  it("refuses a second appointment while one is open, and a past day", () => {
    expect(checkAppointment({ requestStatus: "approved", hasOpenVisit: true, date: later, today })).toMatchObject({
      ok: false,
      code: "appointment_exists",
    });
    expect(checkAppointment({ requestStatus: "approved", hasOpenVisit: false, date: new Date("2026-12-05"), today })).toMatchObject({
      ok: false,
      code: "appointment_past",
    });
  });
});

describe("moving the appointment (MRQ-11, MHI-04)", () => {
  const base = { status: "assigned", changed: true, reason: "The technician is ill.", date: later, today };

  it("is possible until the visit starts, with a reason and a different day or time", () => {
    expect(checkReschedule(base)).toEqual({ ok: true });
    expect(checkReschedule({ ...base, status: "scheduled" })).toEqual({ ok: true });
  });

  it("refuses once the visit has started or ended", () => {
    for (const status of ["in_progress", "pending_admin_validation", "correction_requested", "completed", "cancelled"]) {
      expect(checkReschedule({ ...base, status })).toMatchObject({ ok: false, code: "visit_started" });
    }
  });

  it("refuses the same date and time, a missing reason, and a past day", () => {
    expect(checkReschedule({ ...base, changed: false })).toMatchObject({ ok: false, code: "same_appointment" });
    expect(checkReschedule({ ...base, reason: "  " })).toMatchObject({ ok: false, code: "reason_required" });
    expect(checkReschedule({ ...base, date: new Date("2026-12-01") })).toMatchObject({ ok: false, code: "appointment_past" });
  });
});

describe("giving the visit to someone (MRQ-09)", () => {
  it("is possible until the visit starts", () => {
    expect(checkAssignment("scheduled")).toEqual({ ok: true });
    expect(checkAssignment("assigned")).toEqual({ ok: true });
    for (const status of ["in_progress", "pending_admin_validation", "correction_requested", "completed", "cancelled"]) {
      expect(checkAssignment(status)).toMatchObject({ ok: false, code: "visit_started" });
    }
  });
});
