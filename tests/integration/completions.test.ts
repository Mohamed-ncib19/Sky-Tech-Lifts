import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  getProjectCompletion,
  listCompletionsToReview,
  listEvidenceCategories,
  reviewCompletion,
  saveEvidenceCategory,
  submitCompletion,
} from "@/modules/completions";
import { openFile } from "@/modules/files";
import { listNotifications } from "@/modules/notifications";
import { addElevator, assignToProject, createProject, getProject } from "@/modules/projects";
import { completeTask, createTask, startTask } from "@/modules/tasks";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor, contextFor, createUser } from "../helpers/factories";

beforeAll(seedAccessControl);
beforeEach(resetDb);

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const PDF = Buffer.from("%PDF-1.7 report");
const DAY = new Date("2026-12-01");

// A project with two elevators and its chief. "Finished installation" is the
// only required category, as seeded.
async function setup() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const project = await createProject(admin.ctx, {
    name: "Tower lifts",
    newCustomer: { name: "Tower Offices" },
    newBuilding: { name: "Tower" },
  });
  const lifts = [await addElevator(admin.ctx, { projectId: project.id }), await addElevator(admin.ctx, { projectId: project.id })];
  await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
  const categories = await listEvidenceCategories(admin.ctx);
  const category = (key: string) => categories.find((item) => item.key === key)!;
  return { admin, chief, project, lifts, category };
}

type World = Awaited<ReturnType<typeof setup>>;

const report = (world: World, extra: Partial<Parameters<typeof submitCompletion>[1]> = {}) => ({
  projectId: world.project.id,
  completionDate: DAY,
  description: "Both lifts installed and tested.",
  technicalObservations: "Load test passed at 110 %.",
  workConfirmed: true,
  photos: [{ categoryId: world.category("finished_installation").id, name: "lobby.png", bytes: PNG }],
  ...extra,
});

const submitted = async () => {
  const world = await setup();
  const submission = await submitCompletion(world.chief.ctx, report(world));
  return { ...world, submission };
};

const projectStatus = async (id: string) => (await prisma.project.findUniqueOrThrow({ where: { id } })).status;

describe("evidence categories", () => {
  it("start with the five examples, only the finished installation required", async () => {
    const admin = await actor("admin");
    const categories = await listEvidenceCategories(admin.ctx);
    expect(categories.map((item) => [item.label, item.isRequired])).toEqual([
      ["Finished installation", true],
      ["Cabin", false],
      ["Landing doors", false],
      ["Control panel", false],
      ["Machine room", false],
    ]);
  });

  it("an administrator makes a category required and per elevator; the change is audited", async () => {
    const admin = await actor("admin");
    const cabin = (await listEvidenceCategories(admin.ctx)).find((item) => item.key === "cabin")!;

    await saveEvidenceCategory(admin.ctx, { id: cabin.id, label: "Cabin interior", isRequired: true, perElevator: true });

    const after = (await listEvidenceCategories(admin.ctx)).find((item) => item.id === cabin.id)!;
    expect(after).toMatchObject({ label: "Cabin interior", key: "cabin", isRequired: true, perElevator: true, isActive: true });
    const audit = await prisma.auditLog.findFirst({ where: { action: "completion.category_saved", entityId: cabin.id } });
    expect(audit?.actorId).toBe(admin.user.id);
  });

  it("an administrator adds a category; the same name twice is refused", async () => {
    const admin = await actor("admin");
    const created = await saveEvidenceCategory(admin.ctx, { label: "Shaft pit", isRequired: false, perElevator: false });
    expect(created.key).toBe("shaft_pit");
    expect((await listEvidenceCategories(admin.ctx)).at(-1)).toMatchObject({ label: "Shaft pit" });
    await expect(saveEvidenceCategory(admin.ctx, { label: "Shaft pit" })).rejects.toMatchObject({ code: "category_exists" });
  });

  it("only holders of the configuration permission may change them", async () => {
    const chief = await actor("project_chief");
    await expect(saveEvidenceCategory(chief.ctx, { label: "Shaft pit" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a category switched off is no longer offered nor asked for", async () => {
    const world = await setup();
    const finished = world.category("finished_installation");
    await saveEvidenceCategory(world.admin.ctx, { id: finished.id, label: finished.label, isRequired: true, isActive: false });

    const view = await getProjectCompletion(world.chief.ctx, world.project.id);
    expect(view.categories.map((item) => item.key)).not.toContain("finished_installation");
    const submission = await submitCompletion(
      world.chief.ctx,
      report(world, { photos: [{ categoryId: world.category("cabin").id, name: "cabin.png", bytes: PNG }] }),
    );
    expect(submission.submissionNo).toBe(1);
  });
});

describe("submitting final completion", () => {
  it("creates submission no. 1 and moves the project to pending final approval", async () => {
    const { chief, admin, project, submission, category } = await submitted();

    expect(submission.submissionNo).toBe(1);
    expect(await projectStatus(project.id)).toBe("pending_final_approval");

    const view = await getProjectCompletion(admin.ctx, project.id);
    expect(view.project.status).toBe("pending_final_approval");
    expect(view.submissions).toHaveLength(1);
    expect(view.submissions[0]).toMatchObject({
      submissionNo: 1,
      status: "pending_review",
      description: "Both lifts installed and tested.",
      technicalObservations: "Load test passed at 110 %.",
      completionDate: DAY,
      submittedById: chief.user.id,
      review: null,
      canReview: true,
      requiredCategories: ["Finished installation"],
    });
    expect(view.submissions[0].submittedAt).toBeInstanceOf(Date);
    expect(view.submissions[0].photos).toEqual([
      expect.objectContaining({ name: "lobby.png", categoryId: category("finished_installation").id, categoryLabel: "Finished installation" }),
    ]);
  });

  it("notifies the people who review completions, with a link to the review page", async () => {
    const { admin, chief, project } = await submitted();
    expect(await listNotifications(admin.ctx)).toEqual([
      expect.objectContaining({
        type: "completion.submitted",
        title: "Final completion to review: Tower lifts",
        linkPath: `/admin/projects/${project.id}/completion`,
      }),
    ]);
    expect((await listNotifications(chief.ctx)).map((n) => n.type)).not.toContain("completion.submitted");
    expect(await listCompletionsToReview(admin.ctx)).toEqual([
      expect.objectContaining({ projectId: project.id, projectName: "Tower lifts", submissionNo: 1 }),
    ]);
  });

  it("keeps supporting documents and photo details", async () => {
    const world = await setup();
    await submitCompletion(
      world.chief.ctx,
      report(world, {
        photos: [
          { categoryId: world.category("finished_installation").id, name: "lobby.png", bytes: PNG, caption: "Ground floor" },
          { categoryId: world.category("cabin").id, elevatorId: world.lifts[1].id, name: "cabin.png", bytes: PNG },
        ],
        documents: [{ title: "Load test report", name: "load-test.pdf", bytes: PDF }],
      }),
    );
    const [submission] = (await getProjectCompletion(world.admin.ctx, world.project.id)).submissions;
    expect(submission.photos).toEqual([
      expect.objectContaining({ name: "lobby.png", caption: "Ground floor", elevatorReference: null }),
      expect.objectContaining({ name: "cabin.png", categoryLabel: "Cabin", elevatorReference: world.lifts[1].reference }),
    ]);
    expect(submission.documents).toEqual([expect.objectContaining({ title: "Load test report", name: "load-test.pdf" })]);
    expect(submission.photos[0].uploadedAt).toBeInstanceOf(Date);
  });

  it("is only for the chief of that project", async () => {
    const world = await setup();
    const otherChief = await actor("project_chief");
    const technician = await actor("technician");
    await assignToProject(world.admin.ctx, { projectId: world.project.id, userId: technician.user.id, role: "technician" });

    await expect(submitCompletion(otherChief.ctx, report(world))).rejects.toBeInstanceOf(NotFoundError);
    await expect(submitCompletion(technician.ctx, report(world))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(submitCompletion(world.admin.ctx, report(world))).rejects.toBeInstanceOf(ForbiddenError);
    expect(await projectStatus(world.project.id)).toBe("active");

    expect((await getProjectCompletion(world.chief.ctx, world.project.id)).canSubmit).toBe(true);
    expect((await getProjectCompletion(technician.ctx, world.project.id)).canSubmit).toBe(false);
    expect((await getProjectCompletion(world.admin.ctx, world.project.id)).canSubmit).toBe(false);
  });

  it("is refused while a task required for completion is open, and allowed once it is completed", async () => {
    const world = await setup();
    const task = await createTask(world.admin.ctx, {
      projectId: world.project.id,
      title: "Final safety inspection",
      assigneeId: world.chief.user.id,
      requiresApproval: false,
      requiredForCompletion: true,
    });
    await createTask(world.admin.ctx, { projectId: world.project.id, title: "Tidy the site" });

    await expect(submitCompletion(world.chief.ctx, report(world))).rejects.toMatchObject({
      code: "required_tasks_open",
      message: expect.stringContaining("Final safety inspection"),
    });
    expect((await getProjectCompletion(world.chief.ctx, world.project.id)).blockers).toEqual([
      expect.stringContaining("Final safety inspection"),
    ]);
    expect(await prisma.file.count()).toBe(0);

    await startTask(world.chief.ctx, { taskId: task.id });
    await completeTask(world.chief.ctx, { taskId: task.id });

    expect((await getProjectCompletion(world.chief.ctx, world.project.id)).blockers).toEqual([]);
    expect((await submitCompletion(world.chief.ctx, report(world))).submissionNo).toBe(1);
  });

  it("is refused while a required category has no photo", async () => {
    const world = await setup();
    await expect(
      submitCompletion(
        world.chief.ctx,
        report(world, { photos: [{ categoryId: world.category("cabin").id, name: "cabin.png", bytes: PNG }] }),
      ),
    ).rejects.toMatchObject({ code: "evidence_missing", message: expect.stringContaining("Finished installation") });
    await expect(submitCompletion(world.chief.ctx, report(world, { photos: [] }))).rejects.toMatchObject({
      code: "photos_required",
    });
    expect(await projectStatus(world.project.id)).toBe("active");
    expect(await prisma.file.count()).toBe(0);
  });

  it("asks a per-elevator category for a photo of every elevator", async () => {
    const world = await setup();
    const doors = world.category("landing_doors");
    await saveEvidenceCategory(world.admin.ctx, { id: doors.id, label: doors.label, isRequired: true, perElevator: true });
    const finished = { categoryId: world.category("finished_installation").id, name: "lobby.png", bytes: PNG };
    const door = (index: number) => ({ categoryId: doors.id, elevatorId: world.lifts[index].id, name: `door${index}.png`, bytes: PNG });

    await expect(submitCompletion(world.chief.ctx, report(world, { photos: [finished, door(0)] }))).rejects.toMatchObject({
      code: "evidence_missing",
      message: expect.stringContaining(`Landing doors (${world.lifts[1].reference})`),
    });
    const submission = await submitCompletion(world.chief.ctx, report(world, { photos: [finished, door(0), door(1)] }));
    const view = await getProjectCompletion(world.admin.ctx, world.project.id);
    expect(view.submissions[0]).toMatchObject({ id: submission.id, requiredCategories: ["Finished installation", "Landing doors"] });
  });

  it("needs the description, the technical observations and the confirmation", async () => {
    const world = await setup();
    await expect(submitCompletion(world.chief.ctx, report(world, { description: "  " }))).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(submitCompletion(world.chief.ctx, report(world, { technicalObservations: "" }))).rejects.toMatchObject({
      code: "invalid_input",
    });
    await expect(submitCompletion(world.chief.ctx, report(world, { workConfirmed: false }))).rejects.toMatchObject({
      code: "work_not_confirmed",
    });
    expect(await prisma.projectCompletionSubmission.count()).toBe(0);
  });

  it("is refused while another submission waits for review", async () => {
    const world = await submitted();
    await expect(submitCompletion(world.chief.ctx, report(world))).rejects.toMatchObject({ code: "already_pending" });
    expect(await prisma.projectCompletionSubmission.count()).toBe(1);
  });

  it("refuses a photo in an unknown category, of another project's elevator, or that is not an image", async () => {
    const world = await setup();
    const other = await createProject(world.admin.ctx, {
      name: "Other site",
      newCustomer: { name: "Other" },
      newBuilding: { name: "Other" },
    });
    const foreignLift = await addElevator(world.admin.ctx, { projectId: other.id });
    const finished = world.category("finished_installation").id;

    await expect(
      submitCompletion(
        world.chief.ctx,
        report(world, { photos: [{ categoryId: "00000000-0000-4000-8000-000000000000", name: "x.png", bytes: PNG }] }),
      ),
    ).rejects.toMatchObject({ code: "unknown_category" });
    await expect(
      submitCompletion(
        world.chief.ctx,
        report(world, { photos: [{ categoryId: finished, elevatorId: foreignLift.id, name: "x.png", bytes: PNG }] }),
      ),
    ).rejects.toMatchObject({ code: "elevator_not_of_project" });
    await expect(
      submitCompletion(world.chief.ctx, report(world, { photos: [{ categoryId: finished, name: "x.pdf", bytes: PDF }] })),
    ).rejects.toMatchObject({ code: "photo_not_image" });
    expect(await prisma.projectCompletionSubmission.count()).toBe(0);
  });
});

describe("reviewing a submission", () => {
  it("approval completes the project, records who and when, and puts installed elevators in service", async () => {
    const world = await setup();
    await prisma.elevator.update({ where: { id: world.lifts[0].id }, data: { status: "installation_in_progress" } });
    const submission = await submitCompletion(world.chief.ctx, report(world));

    await reviewCompletion(world.admin.ctx, { submissionId: submission.id, decision: "approved" });

    const project = await prisma.project.findUniqueOrThrow({ where: { id: world.project.id } });
    expect(project.status).toBe("completed");
    expect(project.completedAt).toBeInstanceOf(Date);
    const lifts = await prisma.elevator.findMany({ where: { projectId: project.id }, orderBy: { reference: "asc" } });
    expect(lifts.map((lift) => lift.status)).toEqual(["operational", "planned"]);

    const view = await getProjectCompletion(world.chief.ctx, project.id);
    expect(view.submissions[0]).toMatchObject({
      status: "approved",
      canReview: false,
      review: { decision: "approved", reason: null, reviewerName: expect.stringMatching(/^Test User/) },
    });
    expect(view.submissions[0].review?.at).toBeInstanceOf(Date);
    expect(await listNotifications(world.chief.ctx)).toContainEqual(
      expect.objectContaining({
        type: "completion.approved",
        title: "Final completion approved: Tower lifts",
        linkPath: `/field/projects/${project.id}/completion`,
      }),
    );
    expect(await prisma.auditLog.count({ where: { action: "completion.approved", entityId: submission.id } })).toBe(1);
    expect(await listCompletionsToReview(world.admin.ctx)).toEqual([]);
  });

  it("every other decision needs a reason", async () => {
    const world = await submitted();
    for (const decision of ["rejected", "more_photos_requested", "corrections_requested"] as const) {
      await expect(reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision })).rejects.toMatchObject({
        code: "reason_required",
      });
    }
    expect(await projectStatus(world.project.id)).toBe("pending_final_approval");
    expect(await prisma.projectCompletionReview.count()).toBe(0);
  });

  it("a rejection returns the project to active and tells the chief why", async () => {
    const world = await submitted();

    await reviewCompletion(world.admin.ctx, {
      submissionId: world.submission.id,
      decision: "more_photos_requested",
      reason: "The machine room is not shown.",
    });

    expect(await projectStatus(world.project.id)).toBe("active");
    const view = await getProjectCompletion(world.chief.ctx, world.project.id);
    expect(view.submissions[0]).toMatchObject({
      status: "more_photos_requested",
      review: { decision: "more_photos_requested", reason: "The machine room is not shown." },
    });
    expect(await listNotifications(world.chief.ctx)).toContainEqual(
      expect.objectContaining({
        type: "completion.returned",
        title: "Final completion returned: Tower lifts",
        body: expect.stringContaining("The machine room is not shown."),
      }),
    );
  });

  it("is not for the person who submitted it, even with the review permission", async () => {
    const admin = await actor("admin");
    const user = await createUser({ roles: ["project_chief", "admin"] });
    const both = { user, ctx: await contextFor(user.id) };
    const project = await createProject(admin.ctx, { name: "Tower lifts", newCustomer: { name: "T" }, newBuilding: { name: "T" } });
    await assignToProject(admin.ctx, { projectId: project.id, userId: user.id, role: "chief" });
    const finished = (await listEvidenceCategories(admin.ctx)).find((item) => item.key === "finished_installation")!;
    const submission = await submitCompletion(both.ctx, {
      projectId: project.id,
      completionDate: DAY,
      description: "Done.",
      technicalObservations: "None.",
      workConfirmed: true,
      photos: [{ categoryId: finished.id, name: "lobby.png", bytes: PNG }],
    });

    await expect(reviewCompletion(both.ctx, { submissionId: submission.id, decision: "approved" })).rejects.toMatchObject({
      code: "self_review",
    });
    expect((await getProjectCompletion(both.ctx, project.id)).submissions[0].canReview).toBe(false);
    expect(await projectStatus(project.id)).toBe("pending_final_approval");
  });

  it("needs the review permission, and happens once", async () => {
    const world = await submitted();
    const manager = await actor("project_manager");
    await assignToProject(world.admin.ctx, { projectId: world.project.id, userId: manager.user.id, role: "manager" });

    await expect(
      reviewCompletion(manager.ctx, { submissionId: world.submission.id, decision: "approved" }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision: "approved" });
    await expect(
      reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision: "rejected", reason: "Changed my mind" }),
    ).rejects.toMatchObject({ code: "already_reviewed" });
    expect(await projectStatus(world.project.id)).toBe("completed");
  });
});

describe("resubmission and history", () => {
  it("a new submission follows a rejection, can keep the earlier photos, and leaves the first untouched", async () => {
    const world = await submitted();
    await reviewCompletion(world.admin.ctx, {
      submissionId: world.submission.id,
      decision: "more_photos_requested",
      reason: "Show the machine room.",
    });

    const second = await submitCompletion(
      world.chief.ctx,
      report(world, {
        description: "Both lifts installed, machine room added.",
        keepPhotosOf: world.submission.id,
        photos: [{ categoryId: world.category("machine_room").id, name: "machine-room.png", bytes: PNG }],
      }),
    );
    expect(second.submissionNo).toBe(2);
    await reviewCompletion(world.admin.ctx, { submissionId: second.id, decision: "approved" });

    const view = await getProjectCompletion(world.admin.ctx, world.project.id);
    expect(view.submissions.map((item) => [item.submissionNo, item.status])).toEqual([
      [2, "approved"],
      [1, "more_photos_requested"],
    ]);
    expect(view.submissions[0].photos.map((photo) => photo.name)).toEqual(["lobby.png", "machine-room.png"]);
    expect(view.submissions[1]).toMatchObject({
      description: "Both lifts installed and tested.",
      review: { decision: "more_photos_requested", reason: "Show the machine room." },
    });
    expect(view.submissions[1].photos.map((photo) => photo.name)).toEqual(["lobby.png"]);
    // The kept photo is the same stored file, not a copy.
    expect(view.submissions[0].photos[0].fileId).toBe(view.submissions[1].photos[0].fileId);

    await expect(submitCompletion(world.chief.ctx, report(world))).rejects.toMatchObject({ code: "project_not_active" });
  });

  it("kept photos count towards the required categories", async () => {
    const world = await submitted();
    await reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision: "rejected", reason: "Describe more." });
    const second = await submitCompletion(world.chief.ctx, report(world, { keepPhotosOf: world.submission.id, photos: [] }));
    expect(second.submissionNo).toBe(2);
  });

  it("photos can only be kept from a submission of the same project", async () => {
    const world = await submitted();
    const other = await createProject(world.admin.ctx, { name: "Other", newCustomer: { name: "O" }, newBuilding: { name: "O" } });
    await assignToProject(world.admin.ctx, { projectId: other.id, userId: world.chief.user.id, role: "chief" });
    await expect(
      submitCompletion(world.chief.ctx, { ...report(world), projectId: other.id, photos: [], keepPhotosOf: world.submission.id }),
    ).rejects.toMatchObject({ code: "unknown_submission" });
  });
});

describe("who sees the evidence", () => {
  it("photos open for the project's people and reviewers, not for others", async () => {
    const world = await submitted();
    const [photo] = (await getProjectCompletion(world.admin.ctx, world.project.id)).submissions[0].photos;
    const outsider = await actor("project_chief");

    expect((await openFile(world.admin.ctx, photo.fileId)).mimeType).toBe("image/png");
    expect((await openFile(world.chief.ctx, photo.fileId)).name).toBe("lobby.png");
    await expect(openFile(outsider.ctx, photo.fileId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getProjectCompletion(outsider.ctx, world.project.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("the project page shows the completed status after approval", async () => {
    const world = await submitted();
    await reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision: "approved" });
    expect((await getProject(world.chief.ctx, world.project.id)).status).toBe("completed");
  });
});

// The database refuses these whatever the application does (docs/DATABASE_DESIGN.md §7).
describe("database guards", () => {
  it("a project cannot be marked completed or pending by an ordinary update", async () => {
    const world = await setup();
    for (const status of ["completed", "pending_final_approval"]) {
      await expect(prisma.project.update({ where: { id: world.project.id }, data: { status } })).rejects.toThrow(
        /final completion workflow/,
      );
    }
    await expect(prisma.project.update({ where: { id: world.project.id }, data: { status: "on_hold" } })).resolves.toBeTruthy();
  });

  it("a project waiting for approval cannot be moved by an ordinary update", async () => {
    const world = await submitted();
    await expect(prisma.project.update({ where: { id: world.project.id }, data: { status: "active" } })).rejects.toThrow(
      /final completion workflow/,
    );
  });

  it("a submission cannot be rewritten or deleted, and evidence cannot be added later", async () => {
    const world = await submitted();
    const id = world.submission.id;
    await expect(
      prisma.projectCompletionSubmission.update({ where: { id }, data: { description: "Rewritten" } }),
    ).rejects.toThrow(/only the status/);
    await expect(prisma.projectCompletionSubmission.delete({ where: { id } })).rejects.toThrow(/cannot be deleted/);
    const photo = await prisma.projectCompletionPhoto.findFirstOrThrow({ where: { submissionId: id } });
    await expect(
      prisma.projectCompletionPhoto.create({ data: { submissionId: id, fileId: photo.fileId, categoryId: photo.categoryId } }),
    ).rejects.toThrow(/while its completion submission is being created/);
    await expect(prisma.projectCompletionPhoto.delete({ where: { id: photo.id } })).rejects.toThrow(/append-only/);
  });

  it("a reviewed submission is closed for good", async () => {
    const world = await submitted();
    await reviewCompletion(world.admin.ctx, { submissionId: world.submission.id, decision: "rejected", reason: "Blurred photos." });
    await expect(
      prisma.projectCompletionSubmission.update({ where: { id: world.submission.id }, data: { status: "approved" } }),
    ).rejects.toThrow(/reviewed completion submission cannot be changed/);
    const review = await prisma.projectCompletionReview.findFirstOrThrow();
    await expect(
      prisma.projectCompletionReview.update({ where: { id: review.id }, data: { decision: "approved" } }),
    ).rejects.toThrow(/append-only/);
  });

  it("the submitter cannot be recorded as the reviewer, and a rejection needs its reason", async () => {
    const world = await submitted();
    const base = { submissionId: world.submission.id };
    await expect(
      prisma.projectCompletionReview.create({ data: { ...base, reviewerId: world.chief.user.id, decision: "approved" } }),
    ).rejects.toThrow(/cannot be reviewed by the person who submitted it/);
    await expect(
      prisma.projectCompletionReview.create({ data: { ...base, reviewerId: world.admin.user.id, decision: "rejected" } }),
    ).rejects.toThrow();
    expect(await prisma.projectCompletionReview.count()).toBe(0);
  });

  it("a project has one submission waiting at a time", async () => {
    const world = await submitted();
    await expect(
      prisma.projectCompletionSubmission.create({
        data: {
          projectId: world.project.id,
          submissionNo: 2,
          submittedById: world.chief.user.id,
          completionDate: DAY,
          description: "Second",
          technicalObservations: "None",
          workConfirmed: true,
          requiredCategoriesSnapshot: [],
        },
      }),
    ).rejects.toThrow();
  });
});
