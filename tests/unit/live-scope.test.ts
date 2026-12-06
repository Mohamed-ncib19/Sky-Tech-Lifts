import { describe, expect, it } from "vitest";
import { screenShows } from "@/domain/live-scope";

// An open screen re-reads its data only when the kind of record that changed
// can appear on it. Otherwise every save would make every open screen ask the
// server again, whatever it shows.

describe("which screens a change concerns", () => {
  it("a maintenance change concerns the maintenance screens of the three areas", () => {
    for (const path of ["/admin/maintenance", "/admin/maintenance/abc", "/field/interventions/abc", "/portal/requests", "/portal/requests/abc", "/portal/elevators/abc", "/admin/elevators/abc"]) {
      expect(screenShows(path, "maintenance_request"), path).toBe(true);
      expect(screenShows(path, "maintenance_intervention"), path).toBe(true);
    }
  });

  it("a maintenance change does not concern project, task, customer or employee screens", () => {
    for (const path of ["/admin/projects", "/admin/projects/abc", "/admin/tasks/abc", "/field/tasks/abc", "/field/projects/abc", "/admin/customers/abc", "/admin/employees", "/admin/settings/completion-evidence"]) {
      expect(screenShows(path, "maintenance_request"), path).toBe(false);
    }
  });

  it("a task change concerns task and project screens, not maintenance or the portal", () => {
    for (const path of ["/admin/tasks", "/admin/tasks/abc", "/field/tasks/abc", "/admin/projects/abc", "/field/projects/abc", "/field/projects/abc/completion"]) {
      expect(screenShows(path, "task"), path).toBe(true);
    }
    for (const path of ["/admin/maintenance", "/field/interventions/abc", "/portal", "/portal/requests/abc", "/portal/buildings"]) {
      expect(screenShows(path, "task"), path).toBe(false);
    }
  });

  it("the home screens of the office and of the field show work of every kind", () => {
    for (const entity of ["task", "project", "maintenance_request", "maintenance_intervention", "project_completion_submission"]) {
      expect(screenShows("/admin", entity), entity).toBe(true);
      expect(screenShows("/field", entity), entity).toBe(true);
    }
    expect(screenShows("/portal", "maintenance_request")).toBe(true);
    expect(screenShows("/portal", "project")).toBe(false);
  });

  it("an account change concerns the employee and customer screens only", () => {
    expect(screenShows("/admin/employees/abc", "user")).toBe(true);
    expect(screenShows("/admin/customers/abc", "user")).toBe(true);
    for (const path of ["/admin/maintenance", "/admin/projects/abc", "/field", "/portal", "/admin/tasks"]) {
      expect(screenShows(path, "user"), path).toBe(false);
    }
  });

  it("the notification screens wait for notifications, not for changes", () => {
    for (const path of ["/admin/notifications", "/field/notifications", "/portal/notifications"]) {
      expect(screenShows(path, "task"), path).toBe(false);
    }
  });

  it("when in doubt, the screen re-reads: an unknown screen or an unknown kind of record", () => {
    expect(screenShows("/somewhere/new", "task")).toBe(true);
    expect(screenShows("/admin/reports", "task")).toBe(true);
    expect(screenShows("/admin/maintenance", "something_new")).toBe(true);
  });
});
