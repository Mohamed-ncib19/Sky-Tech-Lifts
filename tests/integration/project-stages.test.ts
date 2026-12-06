import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import {
  addProjectStage,
  assignToProject,
  createProject,
  getProject,
  listProjectStageHistory,
  listProjectStages,
  moveProjectToStage,
  renameProjectStage,
  reorderProjectStage,
  setProjectStageActive,
} from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The lifecycle of a project (PRJ-02): a project moves from stage to stage,
// every move is kept, and the list of stages itself can be changed.

beforeAll(seedAccessControl);
// The stage list is configuration that these tests change: resetDb puts the
// seeded list back before each test.
beforeEach(resetDb);

const NOBODY = "00000000-0000-0000-0000-000000000000";
type Actor = Awaited<ReturnType<typeof actor>>;

async function project(admin: Actor, name = "Royal lifts") {
  const customer = await createCustomer(admin.ctx, { name: `${name} customer` });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  return createProject(admin.ctx, { name, customerId: customer.id, buildingId: building.id });
}
const stages = async () => prisma.projectStage.findMany({ orderBy: { sortOrder: "asc" } });

describe("moving a project through its stages", () => {
  it("starts a new project at the first stage and records that as the first line of its history", async () => {
    const admin = await actor("admin");
    const created = await project(admin);
    const [first] = await stages();

    expect((await getProject(admin.ctx, created.id)).stage).toMatchObject({ id: first.id, label: first.label });
    expect(await listProjectStageHistory(admin.ctx, created.id)).toMatchObject([{ fromLabel: null, toLabel: first.label, actorName: expect.any(String), note: null }]);
  });

  it("moves the project, keeps who moved it, when and why, and audits the move", async () => {
    const admin = await actor("admin");
    const created = await project(admin);
    const [first, , third] = await stages();

    await moveProjectToStage(admin.ctx, { projectId: created.id, stageId: third.id, note: "The contract was signed on site." });

    expect((await getProject(admin.ctx, created.id)).stage).toMatchObject({ id: third.id, label: third.label });
    const history = await listProjectStageHistory(admin.ctx, created.id);
    expect(history).toMatchObject([
      { fromLabel: first.label, toLabel: third.label, note: "The contract was signed on site." },
      { fromLabel: null, toLabel: first.label },
    ]);
    expect(history[0].at).toBeInstanceOf(Date);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "project", entityId: created.id, action: "project.stage_changed" } });
    expect(audit.map((entry) => [entry.actorId, entry.changes])).toEqual([[admin.user.id, { from: first.label, to: third.label }]]);
  });

  it("allows a move back to an earlier stage", async () => {
    const admin = await actor("admin");
    const created = await project(admin);
    const [first, second] = await stages();
    await moveProjectToStage(admin.ctx, { projectId: created.id, stageId: second.id });
    await moveProjectToStage(admin.ctx, { projectId: created.id, stageId: first.id, note: "Moved by mistake." });
    expect((await listProjectStageHistory(admin.ctx, created.id)).map((line) => line.toLabel)).toEqual([first.label, second.label, first.label]);
  });

  it("refuses the stage the project is already in, a stage that is switched off and an unknown one", async () => {
    const admin = await actor("admin");
    const created = await project(admin);
    const [first, second] = await stages();
    await prisma.projectStage.update({ where: { id: second.id }, data: { isActive: false } });

    await expect(moveProjectToStage(admin.ctx, { projectId: created.id, stageId: first.id })).rejects.toMatchObject({ code: "same_stage" });
    await expect(moveProjectToStage(admin.ctx, { projectId: created.id, stageId: second.id })).rejects.toMatchObject({ code: "stage_not_available" });
    await expect(moveProjectToStage(admin.ctx, { projectId: created.id, stageId: NOBODY })).rejects.toMatchObject({ code: "stage_not_available" });
    await expect(moveProjectToStage(admin.ctx, { projectId: NOBODY, stageId: second.id })).rejects.toBeInstanceOf(NotFoundError);
    expect(await listProjectStageHistory(admin.ctx, created.id)).toHaveLength(1);
  });

  it("is for people who edit projects; the chief of the project reads the history but does not move it", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const stranger = await actor("project_chief");
    const created = await project(admin);
    const [, second] = await stages();
    await assignToProject(admin.ctx, { projectId: created.id, userId: chief.user.id, role: "chief" });

    await expect(moveProjectToStage(chief.ctx, { projectId: created.id, stageId: second.id })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await listProjectStageHistory(chief.ctx, created.id)).toHaveLength(1);
    expect((await getProject(chief.ctx, created.id)).canMoveStage).toBe(false);
    expect((await getProject(admin.ctx, created.id)).canMoveStage).toBe(true);
    await expect(listProjectStageHistory(stranger.ctx, created.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("keeps the history unchangeable in the database", async () => {
    const admin = await actor("admin");
    const created = await project(admin);
    await expect(prisma.projectStageHistory.updateMany({ where: { projectId: created.id }, data: { note: "rewritten" } })).rejects.toThrow();
    await expect(prisma.projectStageHistory.deleteMany({ where: { projectId: created.id } })).rejects.toThrow();
  });
});

describe("the list of stages", () => {
  it("shows every stage in order with the number of projects in it", async () => {
    const owner = await actor("super_admin");
    await project(owner);
    const list = await listProjectStages(owner.ctx);
    expect(list).toHaveLength(11);
    expect(list[0]).toMatchObject({ label: "Initial request", isActive: true, projectCount: 1 });
    expect(list[1]).toMatchObject({ projectCount: 0 });
  });

  it("gets a new stage at the end, and a new project can be moved to it", async () => {
    const owner = await actor("super_admin");
    const created = await project(owner);
    const added = await addProjectStage(owner.ctx, { label: "Warranty period" });

    expect((await listProjectStages(owner.ctx)).at(-1)).toMatchObject({ id: added.id, label: "Warranty period", isActive: true });
    await moveProjectToStage(owner.ctx, { projectId: created.id, stageId: added.id });
    expect((await getProject(owner.ctx, created.id)).stage.label).toBe("Warranty period");
    await expect(addProjectStage(owner.ctx, { label: "warranty PERIOD " })).rejects.toMatchObject({ code: "stage_exists" });
    await expect(addProjectStage(owner.ctx, { label: " " })).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("renames a stage everywhere it shows", async () => {
    const owner = await actor("super_admin");
    const created = await project(owner);
    const [first, second] = await stages();
    await renameProjectStage(owner.ctx, first.id, { label: "First contact" });

    expect((await getProject(owner.ctx, created.id)).stage.label).toBe("First contact");
    expect((await listProjectStageHistory(owner.ctx, created.id))[0].toLabel).toBe("First contact");
    await expect(renameProjectStage(owner.ctx, first.id, { label: second.label })).rejects.toMatchObject({ code: "stage_exists" });
  });

  it("switches off a stage no project is in, and refuses for a stage in use or the last one left", async () => {
    const owner = await actor("super_admin");
    const created = await project(owner);
    const all = await stages();
    const [first, second] = all;

    await setProjectStageActive(owner.ctx, second.id, false);
    expect((await getProject(owner.ctx, created.id)).stages.map((stage) => stage.id)).not.toContain(second.id);
    await expect(setProjectStageActive(owner.ctx, first.id, false)).rejects.toMatchObject({ code: "stage_in_use" });

    await setProjectStageActive(owner.ctx, second.id, true);
    expect((await getProject(owner.ctx, created.id)).stages.map((stage) => stage.id)).toContain(second.id);

    // With no project left in the first stage, every stage but one can go.
    await moveProjectToStage(owner.ctx, { projectId: created.id, stageId: second.id });
    for (const stage of all.filter((entry) => entry.id !== second.id)) await setProjectStageActive(owner.ctx, stage.id, false);
    await expect(setProjectStageActive(owner.ctx, second.id, false)).rejects.toMatchObject({ code: "stage_in_use" });
    expect((await listProjectStages(owner.ctx)).filter((stage) => stage.isActive)).toHaveLength(1);
  });

  it("moves a stage up or down in the order", async () => {
    const owner = await actor("super_admin");
    const [first, second, third] = await stages();
    await reorderProjectStage(owner.ctx, third.id, "up");
    expect((await listProjectStages(owner.ctx)).slice(0, 3).map((stage) => stage.id)).toEqual([first.id, third.id, second.id]);
    await reorderProjectStage(owner.ctx, first.id, "down");
    expect((await listProjectStages(owner.ctx)).slice(0, 3).map((stage) => stage.id)).toEqual([third.id, first.id, second.id]);
    // Already first: nothing to do.
    await reorderProjectStage(owner.ctx, third.id, "up");
    expect((await listProjectStages(owner.ctx))[0].id).toBe(third.id);
  });

  it("is changed only by people who manage the system settings, and each change is audited", async () => {
    const owner = await actor("super_admin");
    const admin = await actor("admin");
    const [first] = await stages();
    await expect(addProjectStage(admin.ctx, { label: "Warranty period" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(renameProjectStage(admin.ctx, first.id, { label: "X" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setProjectStageActive(admin.ctx, first.id, false)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(reorderProjectStage(admin.ctx, first.id, "down")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listProjectStages(admin.ctx)).rejects.toBeInstanceOf(ForbiddenError);

    const added = await addProjectStage(owner.ctx, { label: "Warranty period" });
    await renameProjectStage(owner.ctx, added.id, { label: "Warranty" });
    await setProjectStageActive(owner.ctx, added.id, false);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "project_stage", entityId: added.id }, orderBy: { createdAt: "asc" } });
    expect(audit.map((entry) => [entry.action, entry.actorId])).toEqual([
      ["project_stage.created", owner.user.id],
      ["project_stage.renamed", owner.user.id],
      ["project_stage.switched_off", owner.user.id],
    ]);
  });
});
