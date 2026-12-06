import { describe, expect, it } from "vitest";
import { describeActivity } from "@/domain/activity";

// What a line of the activity feed says, from the audit action and what it recorded.
describe("an activity line", () => {
  it("says what happened to a project", () => {
    expect(describeActivity("project.created", { reference: "PRJ-2026-0001" })).toBe("Created the project");
    expect(describeActivity("project.stage_changed", { from: "Initial request", to: "Contract signed" })).toBe(
      "Moved the project from Initial request to Contract signed",
    );
    expect(describeActivity("project.assignment_added", { role: "chief" })).toBe("Added a chief to the team");
    expect(describeActivity("project.assignment_ended", { role: "technician" })).toBe("Took a technician off the team");
  });

  it("names the task and what was done with it", () => {
    expect(describeActivity("task.created", { reference: "TSK-2026-0003" })).toBe("Created task TSK-2026-0003");
    expect(describeActivity("task.submitted", { reference: "TSK-2026-0003" })).toBe("Sent task TSK-2026-0003 for approval");
    expect(describeActivity("task.rejected", { reference: "TSK-2026-0003" })).toBe("Sent task TSK-2026-0003 back");
    expect(describeActivity("task.blocked", { reference: "TSK-2026-0003" })).toBe("Reported a problem on task TSK-2026-0003");
    expect(describeActivity("task.approved", {})).toBe("Approved a task");
  });

  it("says what happened to an elevator and to the final completion", () => {
    expect(describeActivity("elevator.created", { reference: "ELV-2026-0002" })).toBe("Added elevator ELV-2026-0002");
    expect(describeActivity("elevator.status_changed", { reference: "ELV-2026-0002", from: "planned", to: "under_installation" })).toBe(
      "Changed elevator ELV-2026-0002 from planned to under installation",
    );
    expect(describeActivity("completion.submitted", {})).toBe("Sent the final completion for review");
    expect(describeActivity("completion.approved", {})).toBe("Approved the final completion");
    expect(describeActivity("completion.rejected", {})).toBe("Sent the final completion back");
  });

  it("puts any other action into plain words", () => {
    expect(describeActivity("maintenance_request.submitted", {})).toBe("Maintenance request submitted");
    expect(describeActivity("customer.contact_added", null)).toBe("Customer contact added");
    expect(describeActivity("created", {})).toBe("Created");
  });
});
