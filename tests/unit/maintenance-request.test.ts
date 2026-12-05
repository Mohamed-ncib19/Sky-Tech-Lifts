import { describe, expect, it } from "vitest";
import { REQUEST_CATEGORIES, REQUEST_URGENCIES, checkPreferredDate, clientStatus, parsePreferredTime } from "@/domain/maintenance-request";

// Rules of a client's maintenance request (CLP-08..13, docs/ARCHITECTURE.md §5.5).

describe("what a client may choose", () => {
  it("offers the seven categories of the specification (CLP-09)", () => {
    expect(Object.values(REQUEST_CATEGORIES)).toEqual([
      "Preventive maintenance",
      "Elevator inspection",
      "Technical problem",
      "Elevator malfunction",
      "Unusual noise or vibration",
      "Door problem",
      "Other",
    ]);
  });

  it("offers four levels of urgency", () => {
    expect(Object.keys(REQUEST_URGENCIES)).toEqual(["low", "normal", "high", "emergency"]);
  });
});

describe("the preferred date", () => {
  const today = new Date("2026-12-05");

  it("accepts today and later days", () => {
    expect(checkPreferredDate(new Date("2026-12-05"), today)).toEqual({ ok: true });
    expect(checkPreferredDate(new Date("2027-02-01"), today)).toEqual({ ok: true });
  });

  it("refuses a day that has passed", () => {
    expect(checkPreferredDate(new Date("2026-12-04"), today)).toEqual({
      ok: false,
      code: "preferred_date_past",
      message: "Choose today or a later day.",
    });
  });

  it("reads an optional time of day", () => {
    expect(parsePreferredTime("09:30")).toBe("09:30");
    expect(parsePreferredTime("")).toBeNull();
    expect(parsePreferredTime(undefined)).toBeNull();
    expect(() => parsePreferredTime("25:00")).toThrow();
    expect(() => parsePreferredTime("morning")).toThrow();
  });
});

describe("the status a client is shown", () => {
  it("follows the request while no visit exists", () => {
    expect(clientStatus({ request: "pending_admin_review" })).toEqual({ key: "pending_review", label: "Pending review" });
    expect(clientStatus({ request: "info_requested" })).toEqual({ key: "info_needed", label: "More information needed" });
    expect(clientStatus({ request: "rejected" })).toEqual({ key: "rejected", label: "Rejected" });
    expect(clientStatus({ request: "cancelled" })).toEqual({ key: "cancelled", label: "Cancelled" });
    expect(clientStatus({ request: "approved" })).toEqual({ key: "awaiting_appointment", label: "Approved, awaiting appointment" });
    expect(clientStatus({ request: "closed" })).toEqual({ key: "completed", label: "Completed" });
  });

  it("follows the visit once one exists, without exposing the internal validation", () => {
    for (const intervention of ["scheduled", "assigned"]) {
      expect(clientStatus({ request: "approved", intervention }).key).toBe("appointment_confirmed");
    }
    for (const intervention of ["in_progress", "pending_admin_validation", "correction_requested"]) {
      expect(clientStatus({ request: "approved", intervention })).toEqual({ key: "in_progress", label: "In progress" });
    }
    expect(clientStatus({ request: "closed", intervention: "completed" }).key).toBe("completed");
  });

  it("never shows an appointment for a request that is only pending", () => {
    expect(clientStatus({ request: "pending_admin_review" }).key).not.toBe("appointment_confirmed");
  });
});
