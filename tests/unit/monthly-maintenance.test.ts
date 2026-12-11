import { describe, expect, it } from "vitest";
import { monthlyVisitDay, periodOf } from "@/domain/maintenance-contract";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

describe("monthly maintenance", () => {
  it("names the month of a day", () => {
    expect(periodOf(day("2026-12-08"))).toBe("2026-12");
    expect(periodOf(day("2027-01-31"))).toBe("2027-01");
  });

  it("plans the visit on the day of the month the contract started", () => {
    expect(iso(monthlyVisitDay(day("2026-03-15"), day("2026-12-01")))).toBe("2026-12-15");
  });

  it("keeps a 31st inside a shorter month", () => {
    expect(iso(monthlyVisitDay(day("2026-01-31"), day("2027-02-01")))).toBe("2027-02-28");
    expect(iso(monthlyVisitDay(day("2026-01-31"), day("2028-02-01")))).toBe("2028-02-29");
    expect(iso(monthlyVisitDay(day("2026-01-31"), day("2026-04-02")))).toBe("2026-04-30");
  });

  it("never plans a day that has passed", () => {
    expect(iso(monthlyVisitDay(day("2026-03-05"), day("2026-12-08")))).toBe("2026-12-08");
  });

  it("starts with the contract's first day in its first month", () => {
    expect(iso(monthlyVisitDay(day("2026-12-08"), day("2026-12-08")))).toBe("2026-12-08");
  });
});
