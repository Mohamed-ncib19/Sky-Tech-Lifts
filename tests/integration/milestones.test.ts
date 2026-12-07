import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { assignToProject, addMilestone, listMilestones, removeMilestone, setMilestoneDone, createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Milestones of a project (P3-002): the steps a project goes through, each with
// an optional date. Progress is the share that is done. People who create
// projects, and the managers of the project, plan them.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Milestone Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Milestone lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 1,
  });
  const pm = await actor("project_manager");
  await assignToProject(admin.ctx, { projectId: project.id, userId: pm.user.id, role: "manager" });
  return { admin, pm, project, customer };
}

describe("listMilestones", () => {
  it("starts empty and shows added milestones with done / total / mayPlan", async () => {
    const { admin, project, pm } = await world();
    const empty = await listMilestones(admin.ctx, project.id);
    expect(empty.total).toBe(0);
    expect(empty.mayPlan).toBe(true);

    await addMilestone(admin.ctx, { projectId: project.id, title: "Study", dueDate: new Date("2027-06-01T00:00:00Z") });
    await addMilestone(pm.ctx, { projectId: project.id, title: "Install" });

    const listed = await listMilestones(admin.ctx, project.id);
    expect(listed.total).toBe(2);
    expect(listed.done).toBe(0);
    expect(listed.milestones.map((m) => m.title)).toEqual(["Study", "Install"]);
    expect(listed.milestones[0].late).toBe(false);
  });

  it("is refused to a viewer who sees none of the project", async () => {
    const { project } = await world();
    const stranger = await actor("technician");
    await expect(listMilestones(stranger.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("addMilestone", () => {
  it("is allowed to admin and project manager, refused to chief", async () => {
    const { admin, pm, project } = await world();
    const chief = await actor("project_chief");
    // Give the chief an assignment on the project so the project is visible;
    // they still may not plan milestones.
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
    await expect(addMilestone(admin.ctx, { projectId: project.id, title: "Study" })).resolves.toBeDefined();
    await expect(addMilestone(pm.ctx, { projectId: project.id, title: "Install" })).resolves.toBeDefined();
    await expect(addMilestone(chief.ctx, { projectId: project.id, title: "Study" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("records the milestone and an audit entry", async () => {
    const { admin, project } = await world();
    const due = new Date("2027-06-01T00:00:00Z");
    await addMilestone(admin.ctx, { projectId: project.id, title: "Study", dueDate: due });

    const listed = await listMilestones(admin.ctx, project.id);
    expect(listed.milestones[0].title).toBe("Study");
    expect(listed.milestones[0].doneAt).toBeNull();
    expect(listed.milestones[0].dueDate).toEqual(due);

    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "project", entityId: project.id, action: "project.milestone_added" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit!.actorId).toBe(admin.user.id);
  });
});

describe("setMilestoneDone and removeMilestone", () => {
  it("toggles done, reopens, and removes, each audited", async () => {
    const { admin, project } = await world();
    const milestone = await addMilestone(admin.ctx, { projectId: project.id, title: "Study" });

    await setMilestoneDone(admin.ctx, milestone.id, true);
    const listed = await listMilestones(admin.ctx, project.id);
    expect(listed.done).toBe(1);
    expect(listed.milestones[0].doneAt).not.toBeNull();

    await setMilestoneDone(admin.ctx, milestone.id, false);
    expect((await listMilestones(admin.ctx, project.id)).done).toBe(0);

    await removeMilestone(admin.ctx, milestone.id);
    expect((await listMilestones(admin.ctx, project.id)).total).toBe(0);

    const audits = await prisma.auditLog.findMany({
      where: { entityType: "project", entityId: project.id, action: { contains: "milestone" } },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.map((a) => a.action)).toEqual([
      "project.milestone_added",
      "project.milestone_reached",
      "project.milestone_reopened",
      "project.milestone_removed",
    ]);
  });

  it("is not found for an unknown milestone", async () => {
    const { admin } = await world();
    await expect(setMilestoneDone(admin.ctx, "00000000-0000-0000-0000-000000000000", true)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(removeMilestone(admin.ctx, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });
});
