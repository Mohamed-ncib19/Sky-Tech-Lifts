import { describe, expect, it } from "vitest";
import { placeInService } from "@/domain/services";

describe("placeInService", () => {
  it("takes the service of a chief role when none is asked", () => {
    expect(placeInService(["maintenance_chief"], {})).toEqual({ service: "maintenance", specialty: null });
    expect(placeInService(["repair_chief"], {})).toEqual({ service: "repair", specialty: null });
  });

  it("keeps the trade of a montage chief", () => {
    expect(placeInService(["project_chief"], { specialty: "electrical" })).toEqual({ service: "montage", specialty: "electrical" });
  });

  it("refuses a service other than the one the chief role heads", () => {
    expect(placeInService(["project_chief"], { service: "repair" })).toHaveProperty("error");
  });

  it("refuses two chief roles of different services", () => {
    expect(placeInService(["project_chief", "maintenance_chief"], {})).toHaveProperty("error");
  });

  it("refuses a trade outside montage", () => {
    expect(placeInService(["technician"], { service: "repair", specialty: "mechanical" })).toHaveProperty("error");
  });

  it("lets a technician pick a service, and leaves other roles without one", () => {
    expect(placeInService(["technician"], { service: "montage", specialty: "mechanical" })).toEqual({ service: "montage", specialty: "mechanical" });
    expect(placeInService(["finance"], {})).toEqual({ service: null, specialty: null });
  });
});
