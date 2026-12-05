import { describe, expect, it } from "vitest";
import { formatDate, formatMoney } from "@/ui/format";

describe("formatMoney", () => {
  it("groups thousands and always shows three decimals", () => {
    expect(formatMoney("485000.5", "TND")).toBe("485 000.500 TND");
    expect(formatMoney("1000", "TND")).toBe("1 000.000 TND");
    expect(formatMoney("12.125", "EUR")).toBe("12.125 EUR");
  });

  it("keeps every digit of a large amount", () => {
    expect(formatMoney("12345678901.123", "TND")).toBe("12 345 678 901.123 TND");
  });
});

describe("formatDate", () => {
  it("shows a stored calendar date without shifting it by time zone", () => {
    expect(formatDate(new Date("2027-03-31"))).toBe("31 Mar 2027");
  });

  it("says so when there is no date", () => {
    expect(formatDate(null)).toBe("Not set");
  });
});
