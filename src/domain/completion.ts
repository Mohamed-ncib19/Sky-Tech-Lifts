// The rules of final project completion (docs/ARCHITECTURE.md §5.4), as pure
// functions: what blocks a submission and what each review decision does.
// The completions module loads the facts and saves the answer.

export const COMPLETION_DECISIONS = ["approved", "rejected", "more_photos_requested", "corrections_requested"] as const;
export type CompletionDecision = (typeof COMPLETION_DECISIONS)[number];

export type EvidenceRequirement = { id: string; label: string; perElevator: boolean };
export type EvidencePhoto = { categoryId: string; elevatorId?: string | null };
export type ElevatorRef = { id: string; reference: string };
export type MissingEvidence = { categoryId: string; label: string; elevator?: ElevatorRef };

// The required categories that still lack a photo. A per-elevator category
// needs one photo of each elevator of the project; when the project has no
// elevator recorded it needs one photo like any other category.
export function missingEvidence(
  required: EvidenceRequirement[],
  elevators: ElevatorRef[],
  photos: EvidencePhoto[],
): MissingEvidence[] {
  const missing: MissingEvidence[] = [];
  for (const category of required) {
    const ofCategory = photos.filter((photo) => photo.categoryId === category.id);
    if (category.perElevator && elevators.length > 0) {
      for (const elevator of elevators) {
        if (!ofCategory.some((photo) => photo.elevatorId === elevator.id)) {
          missing.push({ categoryId: category.id, label: category.label, elevator });
        }
      }
    } else if (ofCategory.length === 0) {
      missing.push({ categoryId: category.id, label: category.label });
    }
  }
  return missing;
}

export type SubmissionFacts = {
  projectStatus: string;
  hasPendingSubmission: boolean;
  // Titles of the tasks marked "required for completion" that are not completed.
  openRequiredTasks: string[];
  photoCount: number;
  missing: MissingEvidence[];
  workConfirmed: boolean;
};

export type Refusal = { ok: false; code: string; message: string };

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

// Whether a submission may be created. The first reason found is returned, in
// the order a person would fix them.
export function checkSubmission(facts: SubmissionFacts): { ok: true } | Refusal {
  if (facts.hasPendingSubmission) {
    return refuse("already_pending", "A submission is already waiting for review.");
  }
  if (facts.projectStatus !== "active") {
    return refuse("project_not_active", "Only an active project can be submitted for final completion.");
  }
  if (facts.openRequiredTasks.length > 0) {
    return refuse("required_tasks_open", `Finish the required tasks first: ${facts.openRequiredTasks.join(", ")}.`);
  }
  if (facts.photoCount === 0) {
    return refuse("photos_required", "Add at least one photo of the finished installation.");
  }
  if (facts.missing.length > 0) {
    const names = facts.missing.map((item) => (item.elevator ? `${item.label} (${item.elevator.reference})` : item.label));
    return refuse("evidence_missing", `Photos are missing for: ${names.join("; ")}.`);
  }
  if (!facts.workConfirmed) {
    return refuse("work_not_confirmed", "Confirm that the required installation work is complete.");
  }
  return { ok: true };
}

// What a review decision does. Only approval completes the project; every
// other decision needs a reason and returns the project to active.
export function reviewEffect(
  decision: CompletionDecision,
  reason?: string,
): { ok: true; submissionStatus: CompletionDecision; projectStatus: "completed" | "active" } | Refusal {
  if (decision === "approved") return { ok: true, submissionStatus: "approved", projectStatus: "completed" };
  if (!reason?.trim()) {
    return refuse("reason_required", "Say why: a reason is required unless you approve.");
  }
  return { ok: true, submissionStatus: decision, projectStatus: "active" };
}
