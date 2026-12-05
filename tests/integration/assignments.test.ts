import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listNotifications } from "@/modules/notifications";
import {
  assignToProject,
  createProject,
  endProjectAssignment,
  getProject,
  listProjects,
  replaceProjectAssignment,
} from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { actor, createUser } from "../helpers/factories";
import { resetDb, seedAccessControl } from "../helpers/db";

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function setup() {
  const admin = await actor("admin");
  const project = await createProject(admin.ctx, {
    name: "Tower lifts",
    newCustomer: { name: "Tower Offices" },
    newBuilding: { name: "Tower" },
  });
  const other = await createProject(admin.ctx, {
    name: "Annex lifts",
    newCustomer: { name: "Annex Hotel" },
    newBuilding: { name: "Annex" },
  });
  return { admin, project, other };
}

// Scenario A steps 3, 5 and 6; docs/ARCHITECTURE.md §4.2 and §5.2.
describe("project assignments", () => {
  it("assigns a chief, shows them on the project and notifies them", async () => {
    const { admin, project } = await setup();
    const chief = await actor("project_chief");

    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    const detail = await getProject(admin.ctx, project.id);
    expect(detail.team).toEqual([
      expect.objectContaining({ userId: chief.user.id, role: "chief", fullName: expect.stringMatching(/^Test User/) }),
    ]);
    const [notification] = await listNotifications(chief.ctx);
    expect(notification).toMatchObject({
      type: "project.assigned",
      linkPath: `/field/projects/${project.id}`,
      readAt: null,
    });
    expect(notification.title).toContain("Tower lifts");
    const audit = await prisma.auditLog.findFirst({ where: { action: "project.assignment_added" } });
    expect(audit).toMatchObject({ actorId: admin.user.id, entityId: project.id });
  });

  it("lets an assigned chief see that project and no other", async () => {
    const { admin, project, other } = await setup();
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    expect((await listProjects(chief.ctx)).map((p) => p.id)).toEqual([project.id]);
    expect((await getProject(chief.ctx, project.id)).name).toBe("Tower lifts");
    await expect(getProject(chief.ctx, other.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("hides every project from a chief with no assignment", async () => {
    const { project } = await setup();
    const chief = await actor("project_chief");
    expect(await listProjects(chief.ctx)).toEqual([]);
    await expect(getProject(chief.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("never shows the contract value to a chief", async () => {
    const admin = await actor("admin");
    const project = await createProject(admin.ctx, {
      name: "Priced",
      newCustomer: { name: "Priced Hotel" },
      newBuilding: { name: "Main" },
      contractValue: "1000.000",
    });
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    expect((await getProject(chief.ctx, project.id)).contractValue).toBeNull();
    expect((await getProject(admin.ctx, project.id)).contractValue).not.toBeNull();
  });

  it("ends an assignment: access stops at once and the row is kept", async () => {
    const { admin, project } = await setup();
    const chief = await actor("project_chief");
    const assignment = await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    await endProjectAssignment(admin.ctx, { assignmentId: assignment.id, reason: "Moved to another site" });

    await expect(getProject(chief.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
    const row = await prisma.projectAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(row).toMatchObject({ endedById: admin.user.id, endReason: "Moved to another site" });
    expect(row.endedAt).not.toBeNull();
    const detail = await getProject(admin.ctx, project.id);
    expect(detail.team).toEqual([]);
    expect(detail.pastTeam).toEqual([expect.objectContaining({ userId: chief.user.id, endReason: "Moved to another site" })]);
  });

  it("replaces a chief: the old row ends, a new row starts, both stay in the history", async () => {
    const { admin, project } = await setup();
    const first = await actor("project_chief");
    const second = await actor("project_chief");
    const assignment = await assignToProject(admin.ctx, { projectId: project.id, userId: first.user.id, role: "chief" });

    await replaceProjectAssignment(admin.ctx, { assignmentId: assignment.id, userId: second.user.id, reason: "Sick leave" });

    const rows = await prisma.projectAssignment.findMany({ where: { projectId: project.id }, orderBy: { assignedAt: "asc" } });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: assignment.id, userId: first.user.id, endReason: "Sick leave" });
    expect(rows[0].endedAt).not.toBeNull();
    expect(rows[1]).toMatchObject({ userId: second.user.id, assignmentRole: "chief", endedAt: null });
    await expect(getProject(first.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await getProject(second.ctx, project.id)).id).toBe(project.id);
    expect((await listNotifications(second.ctx))[0]).toMatchObject({ type: "project.assigned" });
  });

  it("refuses the same person twice in the same role, and allows a second role", async () => {
    const { admin, project } = await setup();
    const person = await actor("project_manager");
    await assignToProject(admin.ctx, { projectId: project.id, userId: person.user.id, role: "manager" });

    await expect(
      assignToProject(admin.ctx, { projectId: project.id, userId: person.user.id, role: "manager" }),
    ).rejects.toMatchObject({ code: "already_assigned" });
    await assignToProject(admin.ctx, { projectId: project.id, userId: person.user.id, role: "technician" });
    expect((await getProject(admin.ctx, project.id)).team).toHaveLength(2);
  });

  it("assigns only active employees", async () => {
    const { admin, project } = await setup();
    const deactivated = await createUser({ roles: ["project_chief"], status: "deactivated" });
    const client = await createUser({ roles: ["client"] });

    for (const user of [deactivated, client]) {
      await expect(
        assignToProject(admin.ctx, { projectId: project.id, userId: user.id, role: "chief" }),
      ).rejects.toMatchObject({ code: "user_not_assignable" });
    }
  });

  it("refuses an unknown role", async () => {
    const { admin, project } = await setup();
    const chief = await actor("project_chief");
    await expect(
      assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "owner" as never }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("lets a project manager manage the team of a project they manage, and no other", async () => {
    const { admin, project, other } = await setup();
    const manager = await actor("project_manager");
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: manager.user.id, role: "manager" });

    await assignToProject(manager.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
    expect((await getProject(manager.ctx, project.id)).team).toHaveLength(2);

    await expect(
      assignToProject(manager.ctx, { projectId: other.id, userId: chief.user.id, role: "chief" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("does not let a manager who is only a technician on a project manage its team", async () => {
    const { admin, project } = await setup();
    const manager = await actor("project_manager");
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: manager.user.id, role: "technician" });

    await expect(
      assignToProject(manager.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("does not let a chief assign anyone", async () => {
    const { admin, project } = await setup();
    const chief = await actor("project_chief");
    const technician = await actor("technician");
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    await expect(
      assignToProject(chief.ctx, { projectId: project.id, userId: technician.user.id, role: "technician" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getProject(chief.ctx, project.id)).canAssign).toBe(false);
  });

  it("the database itself refuses two active rows for the same person and role", async () => {
    const { admin, project } = await setup();
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });

    await expect(
      prisma.projectAssignment.create({
        data: { projectId: project.id, userId: chief.user.id, assignmentRole: "chief", assignedById: admin.user.id },
      }),
    ).rejects.toThrow();
  });
});
