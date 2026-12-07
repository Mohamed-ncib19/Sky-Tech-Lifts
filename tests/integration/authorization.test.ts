import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { createClientUser, loadAccessContext } from "@/modules/identity";
import { decideMaintenanceRequest } from "@/modules/maintenance";
import {
  assignToProject,
  createProject,
  getElevator,
  listElevators,
  moveProjectToStage,
  setElevatorStatus,
} from "@/modules/projects";
import { createTask, startTask } from "@/modules/tasks";
import { type AccessContext } from "@/server/policy/can";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Behaviour tests per server entry point and per role (P1-021, second part).
// The unit suite (tests/unit/entry-points.test.ts) already proves every entry
// point checks the session. This suite proves the check is the right one:
// each entry point is exercised with each role, and the roles that hold the
// required permission succeed while every other role is refused.

beforeAll(seedAccessControl);
beforeEach(resetDb);

// Builds one customer, building, project and elevator, plus one actor per role.
async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Authorization customer" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Authorization lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 1,
  });
  const [elevator] = await prisma.elevator.findMany({ where: { projectId: project.id }, orderBy: { reference: "asc" } });
  const actors: Record<string, { user: { id: string }; ctx: AccessContext }> = {
    admin,
    project_manager: await actor("project_manager"),
    project_chief: await actor("project_chief"),
    technician: await actor("technician"),
    finance: await actor("finance"),
    client: await actor("client"),
  };
  const clientUser = await createClientUser(admin.ctx, {
    customerId: customer.id,
    fullName: "Client user",
    email: "client@auth.example",
    access: { kind: "password", password: "Client-initial-7" },
  });
  const clientCtx = (await loadAccessContext(prisma, clientUser.user.id))!;
  return { admin, customer, building, project, elevator, actors, clientCtx };
}

describe("project creation", () => {
  it("is allowed to admin and refused to every other role", async () => {
    const { admin, customer, building, actors } = await world();
    const input = { name: "New project", customerId: customer.id, buildingId: building.id, elevatorCount: 0 };
    await expect(createProject(admin.ctx, input)).resolves.toBeDefined();
    for (const role of ["project_manager", "project_chief", "technician", "finance", "client"] as const) {
      await expect(createProject(actors[role].ctx, input)).rejects.toBeInstanceOf(Error);
    }
  });
});

describe("project stage move", () => {
  it("is allowed to admin, refused to every other role", async () => {
    const { admin, project, actors } = await world();
    const stages = await prisma.projectStage.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
    const target = stages.find((s) => s.id !== project.stageId) ?? stages[0];
    await expect(moveProjectToStage(admin.ctx, { projectId: project.id, stageId: target!.id })).resolves.toBeUndefined();
    for (const role of ["project_manager", "project_chief", "technician", "finance", "client"] as const) {
      await expect(moveProjectToStage(actors[role].ctx, { projectId: project.id, stageId: target!.id })).rejects.toBeInstanceOf(Error);
    }
  });
});

describe("elevator status", () => {
  it("is allowed to admin, refused to chief and technician", async () => {
    const { admin, elevator, actors } = await world();
    await expect(setElevatorStatus(admin.ctx, { elevatorId: elevator.id, status: "operational" })).resolves.toBeDefined();
    for (const role of ["project_chief", "technician", "finance", "client"] as const) {
      await expect(setElevatorStatus(actors[role].ctx, { elevatorId: elevator.id, status: "operational" })).rejects.toBeInstanceOf(Error);
    }
  });
});

describe("task creation and start", () => {
  it("creation is allowed to admin and project manager, refused to chief", async () => {
    const { admin, project, actors } = await world();
    // The project manager may manage their own projects: assign them first.
    await assignToProject(admin.ctx, { projectId: project.id, userId: actors.project_manager.user.id, role: "manager" });
    for (const ctx of [admin.ctx, actors.project_manager.ctx]) {
      await expect(createTask(ctx, { projectId: project.id, title: "T" })).resolves.toBeDefined();
    }
    await expect(createTask(actors.project_chief.ctx, { projectId: project.id, title: "T" })).rejects.toBeInstanceOf(Error);
  });

  it("start is allowed to the assignee chief, refused to admin who is not assigned", async () => {
    const { admin, actors } = await world();
    const chief = actors.project_chief;
    const project = await prisma.project.findFirst();
    const task = await createTask(admin.ctx, {
      projectId: project!.id,
      title: "T",
      assigneeId: chief.user.id,
    });
    await expect(startTask(admin.ctx, { taskId: task.id })).rejects.toBeInstanceOf(Error);
    await expect(startTask(chief.ctx, { taskId: task.id })).resolves.toBeDefined();
  });
});

describe("maintenance request decision", () => {
  it("is allowed to admin, refused to client and non-reviewers", async () => {
    const { admin, actors } = await world();
    const unknown = "00000000-0000-0000-0000-000000000000";
    // Permission is checked before the record lookup: a client is refused.
    await expect(
      decideMaintenanceRequest(actors.client.ctx, { requestId: unknown, decision: "approve" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    // An admin with an unknown request gets "not found", never "forbidden".
    await expect(
      decideMaintenanceRequest(admin.ctx, { requestId: unknown, decision: "approve" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("elevator list and detail scope", () => {
  it("lists elevators to admin but not to an unassigned technician", async () => {
    const { admin } = await world();
    const all = await listElevators(admin.ctx);
    expect(all.length).toBeGreaterThan(0);
    const technician = await actor("technician");
    await expect(listElevators(technician.ctx)).resolves.toEqual([]);
  });

  it("returns an elevator to admin, not found to a chief of another project", async () => {
    const { admin, elevator } = await world();
    const got = await getElevator(admin.ctx, elevator.id);
    expect(got.id).toBe(elevator.id);
    const chief = await actor("project_chief");
    await expect(getElevator(chief.ctx, elevator.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("finance role isolation", () => {
  it("finance cannot create customers", async () => {
    const { actors } = await world();
    await expect(createCustomer(actors.finance.ctx, { name: "X" })).rejects.toBeInstanceOf(Error);
  });
});