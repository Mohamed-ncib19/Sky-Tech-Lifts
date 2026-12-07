// What a line of the activity feed says. The feed is read from the audit log:
// each entry has an action ("task.approved") and what it recorded at the time.

type Recorded = Record<string, unknown> | null | undefined;

const text = (recorded: Recorded, key: string) => (typeof recorded?.[key] === "string" ? (recorded[key] as string) : null);
const words = (value: string) => value.replace(/[._]+/g, " ");
const capital = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

// "a chief", "a manager", "a technician"; "a person" when the role is not known.
const member = (recorded: Recorded) => `a ${text(recorded, "role") ?? "person"}`;
const task = (recorded: Recorded) => (text(recorded, "reference") ? `task ${text(recorded, "reference")}` : "a task");
const elevator = (recorded: Recorded) => (text(recorded, "reference") ? `elevator ${text(recorded, "reference")}` : "an elevator");

const TASK_ACTIONS: Record<string, (subject: string) => string> = {
  created: (subject) => `Created ${subject}`,
  assigned: (subject) => `Assigned ${subject}`,
  reassigned: (subject) => `Gave ${subject} to someone else`,
  started: (subject) => `Started ${subject}`,
  progress_updated: (subject) => `Updated the progress of ${subject}`,
  blocked: (subject) => `Reported a problem on ${subject}`,
  unblocked: (subject) => `Lifted the problem on ${subject}`,
  submitted: (subject) => `Sent ${subject} for approval`,
  approved: (subject) => `Approved ${subject}`,
  rejected: (subject) => `Sent ${subject} back`,
  resumed: (subject) => `Resumed ${subject}`,
  edited: (subject) => `Edited ${subject}`,
};

const SENTENCES: Record<string, (recorded: Recorded) => string> = {
  "project.created": () => "Created the project",
  "project.stage_changed": (r) => `Moved the project from ${text(r, "from") ?? "one stage"} to ${text(r, "to") ?? "another"}`,
  "project.assignment_added": (r) => `Added ${member(r)} to the team`,
  "project.assignment_ended": (r) => `Took ${member(r)} off the team`,
  "elevator.created": (r) => `Added ${elevator(r)}`,
  "elevator.status_changed": (r) => `Changed ${elevator(r)} from ${words(text(r, "from") ?? "one status")} to ${words(text(r, "to") ?? "another")}`,
  "project.milestone_added": (r) => `Added the milestone "${text(r, "title") ?? ""}"`,
  "project.milestone_reached": (r) => `Reached the milestone "${text(r, "title") ?? ""}"`,
  "project.milestone_reopened": (r) => `Reopened the milestone "${text(r, "title") ?? ""}"`,
  "project.milestone_removed": (r) => `Removed the milestone "${text(r, "title") ?? ""}"`,
  "project.handed_over": (r) => `Handed the project over to ${text(r, "receivedBy") ?? "the customer"}`,
  "project.after_sales_note_added": () => "Added an after-sales note",
  "document.added": (r) => `Filed the document "${text(r, "title") ?? ""}"`,
  "document.removed": (r) => `Removed the document "${text(r, "title") ?? ""}"`,
  "elevator.updated": (r) => `Updated the profile of ${elevator(r)}`,
  "stock.issued": () => "Took stock out for the project",
  "expense.recorded": () => "Recorded an expense on the project",
  "completion.submitted": () => "Sent the final completion for review",
  "completion.approved": () => "Approved the final completion",
  "completion.rejected": () => "Sent the final completion back",
  "completion.more_photos_requested": () => "Asked for more photos before the final completion",
  "completion.corrections_requested": () => "Asked for corrections before the final completion",
};

// A short phrase for one audit entry. An action without its own wording is put
// into plain words ("maintenance_request.submitted" reads "Maintenance request submitted").
export function describeActivity(action: string, recorded: Recorded): string {
  const sentence = SENTENCES[action];
  if (sentence) return sentence(recorded);
  if (action.startsWith("task.")) {
    const phrase = TASK_ACTIONS[action.slice("task.".length)];
    if (phrase) return phrase(task(recorded));
  }
  return capital(words(action));
}
