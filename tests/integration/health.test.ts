import { describe, expect, it } from "vitest";
import { healthResponse } from "@/server/health";

// What a load balancer asks each running copy of the application: can you
// serve? A copy that cannot reach the database is taken out of rotation.

describe("health check", () => {
  it("answers 200 when the database answers", async () => {
    const response = await healthResponse();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 503, with no detail, when the database does not answer", async () => {
    const response = await healthResponse(() => Promise.reject(new Error("connection refused at 10.0.0.5:5432")));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });

  it("answers 503 when the database is too slow to answer", async () => {
    const response = await healthResponse(() => new Promise(() => {}), 50);

    expect(response.status).toBe(503);
  });
});
