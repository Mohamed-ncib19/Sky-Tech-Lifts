import { describe, expect, it } from "vitest";
import { checkContractDates, checkInspection, contractState } from "@/domain/maintenance-contract";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const today = day("2026-06-15");

describe("the state of a maintenance contract", () => {
  it("is upcoming before its first day, active from the first to the last day, expired after", () => {
    expect(contractState({ startDate: day("2026-07-01"), endDate: day("2027-06-30"), endedAt: null }, today)).toBe("upcoming");
    expect(contractState({ startDate: day("2026-06-15"), endDate: day("2027-06-14"), endedAt: null }, today)).toBe("active");
    expect(contractState({ startDate: day("2025-06-16"), endDate: day("2026-06-15"), endedAt: null }, today)).toBe("active");
    expect(contractState({ startDate: day("2025-06-15"), endDate: day("2026-06-14"), endedAt: null }, today)).toBe("expired");
  });

  it("stays active without an end date", () => {
    expect(contractState({ startDate: day("2020-01-01"), endDate: null, endedAt: null }, today)).toBe("active");
  });

  it("is ended once it was ended early, whatever its dates", () => {
    expect(contractState({ startDate: day("2026-01-01"), endDate: day("2026-12-31"), endedAt: day("2026-03-01") }, today)).toBe("ended");
  });
});

describe("the dates of a contract", () => {
  it("accept a last day on or after the first, or none", () => {
    expect(checkContractDates(day("2026-01-01"), day("2026-01-01"))).toEqual({ ok: true });
    expect(checkContractDates(day("2026-01-01"), null)).toEqual({ ok: true });
  });

  it("refuse a last day before the first", () => {
    expect(checkContractDates(day("2026-01-02"), day("2026-01-01"))).toMatchObject({ ok: false, code: "end_before_start" });
  });
});

describe("planning an inspection under a contract", () => {
  const contract = { startDate: day("2026-01-01"), endDate: day("2026-12-31"), endedAt: null };
  const facts = { contract, covered: true, date: day("2026-06-20"), today };

  it("is accepted for a covered elevator, today or later, inside the contract", () => {
    expect(checkInspection(facts)).toEqual({ ok: true });
    expect(checkInspection({ ...facts, date: today })).toEqual({ ok: true });
    expect(checkInspection({ ...facts, date: day("2026-12-31") })).toEqual({ ok: true });
  });

  it("is refused once the contract was ended", () => {
    expect(checkInspection({ ...facts, contract: { ...contract, endedAt: day("2026-03-01") } })).toMatchObject({ ok: false, code: "contract_ended" });
  });

  it("is refused for an elevator the contract does not cover", () => {
    expect(checkInspection({ ...facts, covered: false })).toMatchObject({ ok: false, code: "elevator_not_in_contract" });
  });

  it("is refused in the past", () => {
    expect(checkInspection({ ...facts, date: day("2026-06-14") })).toMatchObject({ ok: false, code: "appointment_past" });
  });

  it("is refused outside the contract's dates", () => {
    expect(checkInspection({ ...facts, date: day("2027-01-01") })).toMatchObject({ ok: false, code: "outside_contract" });
    const later = { startDate: day("2026-07-01"), endDate: null, endedAt: null };
    expect(checkInspection({ ...facts, contract: later, date: day("2026-06-20") })).toMatchObject({ ok: false, code: "outside_contract" });
  });
});
