import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listProjectActivity, listRecentActivity } from "@/modules/activity";
import { createBuilding, createCustomer } from "@/modules/customers";
import { addElevator, assignToProject, createProject, moveProjectToStage, setElevatorStatus } from "@/modules/projects";
import { createTask, startTask } from "@/modules/tasks";
import { prisma } from "@/server/db";
import { NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The activity feed (P2-019): who did what, newest first, read from the audit
// log, and never more than the viewer may see.

beforeAll(seedAccessControl);
beforeEach(resetDb);

type Actor = Awaited<ReturnType<typeof actor>>;

async function projectOf(admin: Actor, name: string) {
  const customer = await createCustomer(admin.ctx, { name: `${name} customer` });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  return createProject(admin.ctx, { name, customerId: customer.id, buildingId: building.id });
}

async function busyProject(admin: Actor, chief: Actor, name = "Royal lifts") {
  const project = await projectOf(admin, name);
  await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
  const elevator = await addElevator(admin.ctx, { projectId: project.id });
  const task = await createTask(admin.ctx, { projectId: project.id, title: "Fit the rails", assigneeId: chief.user.id });
  await startTask(chief.ctx, { taskId: task.id });
  await setElevatorStatus(admin.ctx, { elevatorId: elevator.id, status: "installation_in_progress" });
  const stage = await prisma.projectStage.findFirstOrThrow({ where: { key: "contract_signed" } });
  await moveProjectToStage(admin.ctx, { projectId: project.id, stageId: stage.id });
  return { project, elevator, task };
}

describe("the activity of a project", () => {
  it("lists what was done on the project, its tasks and its elevators, newest first, with who did it", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { project, elevator, task } = await busyProject(admin, chief);

    const feed = await listProjectActivity(admin.ctx, project.id);

    expect(feed.map((line) => line.text)).toEqual([
      "Moved the project from Initial request to Contract signed",
      `Changed elevator ${elevator.reference} from planned to installation in progress`,
      `Started task ${task.reference}`,
      `Created task ${task.reference}`,
      `Added elevator ${elevator.reference}`,
      "Added a chief to the team",
      "Created the project",
    ]);
    const adminName = (await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: admin.user.id } })).fullName;
    const chiefName = (await prisma.employeeProfile.findUniqueOrThrow({ where: { userId: chief.user.id } })).fullName;
    expect(feed[0]).toMatchObject({ actorName: adminName, at: expect.any(Date) });
    expect(feed[2].actorName).toBe(chiefName);
  });

  it("keeps the order of things saved in one go: a project, then its elevators", async () => {
    const admin = await actor("admin");
    const customer = await createCustomer(admin.ctx, { name: "Order customer" });
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
    for (let round = 0; round < 4; round += 1) {
      const project = await createProject(admin.ctx, { name: `Order ${round}`, customerId: customer.id, buildingId: building.id, elevatorCount: 3 });
      const texts = (await listProjectActivity(admin.ctx, project.id)).map((line) => line.text);
      expect(texts.at(-1)).toBe("Created the project");
      expect(texts.slice(0, 3)).toEqual([...texts.slice(0, 3)].sort().reverse());
    }
  });

  it("holds nothing of another project and nothing about customers or accounts", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { project } = await busyProject(admin, chief);
    const other = await projectOf(admin, "Lac lifts");
    await createTask(admin.ctx, { projectId: other.id, title: "Other work" });

    expect(await listProjectActivity(admin.ctx, other.id)).toHaveLength(2);
    expect(await listProjectActivity(admin.ctx, project.id)).toHaveLength(7);
  });

  it("is read by the people of the project and refused to the others", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const stranger = await actor("project_chief");
    const { project } = await busyProject(admin, chief);

    expect(await listProjectActivity(chief.ctx, project.id)).toHaveLength(7);
    await expect(listProjectActivity(stranger.ctx, project.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(listProjectActivity(admin.ctx, "not-an-id")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("keeps to the newest lines when asked for a few", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { project } = await busyProject(admin, chief);
    expect((await listProjectActivity(admin.ctx, project.id, 2)).map((line) => line.text)).toEqual([
      "Moved the project from Initial request to Contract signed",
      expect.stringContaining("Changed elevator"),
    ]);
  });
});

describe("the recent activity of the dashboard", () => {
  it("shows an administrator the newest lines of every kind, each with its project when it has one", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const { project } = await busyProject(admin, chief);
    await createCustomer(admin.ctx, { name: "Lac Residence" });

    const feed = await listRecentActivity(admin.ctx, 3);

    expect(feed.map((line) => [line.text, line.project?.name ?? null])).toEqual([
      ["Customer created", null],
      ["Moved the project from Initial request to Contract signed", "Royal lifts"],
      [expect.stringContaining("Changed elevator"), "Royal lifts"],
    ]);
    expect(feed[1].project).toEqual({ id: project.id, name: "Royal lifts" });
  });

  it("shows a project manager only the lines of their own projects", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const manager = await actor("project_manager");
    const { project } = await busyProject(admin, chief);
    const other = await projectOf(admin, "Lac lifts");
    await assignToProject(admin.ctx, { projectId: other.id, userId: manager.user.id, role: "manager" });

    const feed = await listRecentActivity(manager.ctx, 50);

    expect(feed.map((line) => line.project?.id)).toEqual([other.id, other.id]);
    expect(feed.map((line) => line.text)).toEqual(["Added a manager to the team", "Created the project"]);
    expect(feed.some((line) => line.project?.id === project.id)).toBe(false);
  });

  it("shows nothing to a person with no project and no administration right", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const technician = await actor("technician");
    await busyProject(admin, chief);
    expect(await listRecentActivity(technician.ctx)).toEqual([]);
  });
});
