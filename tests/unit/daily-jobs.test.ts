import { describe, expect, it } from "vitest";
import { dailyJobsEnabled } from "@/jobs/daily";

// When the scheduled work runs inside the application (P2-016).
describe("the daily jobs switch", () => {
  it("is on in production and off elsewhere, unless said otherwise", () => {
    expect(dailyJobsEnabled({ NODE_ENV: "production" })).toBe(true);
    expect(dailyJobsEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(dailyJobsEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(dailyJobsEnabled({ NODE_ENV: "production", DAILY_JOBS: "off" })).toBe(false);
    expect(dailyJobsEnabled({ NODE_ENV: "development", DAILY_JOBS: "on" })).toBe(true);
  });

  it("stays off while the application is being built", () => {
    expect(dailyJobsEnabled({ NODE_ENV: "production", NEXT_PHASE: "phase-production-build" })).toBe(false);
  });
});
