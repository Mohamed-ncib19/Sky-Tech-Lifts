import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getEmployeeWorkHistory } from "@/modules/dashboard";
import { assignToProject, createProject, endProjectAssignment } from "@/modules/projects";
import { approveTask, completeTask, createTask, rejectTask, resumeTask, startTask } from "@/modules/tasks";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// The work and performance history of a person (CHF-09, P2-017): their
// projects, their tasks with approvals and rejections, their maintenance
// visits and the final completions they submitted.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => {
  const date = new Date(new Date().toISOString().slice(0, 10));
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
};

async function world() {
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const other = await actor("project_chief");
  const project = (name: string) => createProject(admin.ctx, { name, newCustomer: { name: `${name} customer` }, newBuilding: { name: "Tower" } });
  const royal = await project("Royal lifts");
  const lac = await project("Lac lift");
  await assignToProject(admin.ctx, { projectId: royal.id, userId: chief.user.id, role: "chief" });
  const past = await assignToProject(admin.ctx, { projectId: lac.id, userId: chief.user.id, role: "chief" });
  await endProjectAssignment(admin.ctx, { assignmentId: past.id });

  // Sent back once, then approved.
  const rails = await createTask(admin.ctx, { projectId: royal.id, title: "Fit the rails", assigneeId: chief.user.id });
  await startTask(chief.ctx, { taskId: rails.id });
  await completeTask(chief.ctx, { taskId: rails.id });
  await rejectTask(admin.ctx, { taskId: rails.id, reason: "The rails are not aligned." });
  await resumeTask(chief.ctx, { taskId: rails.id });
  await completeTask(chief.ctx, { taskId: rails.id });
  await approveTask(admin.ctx, { taskId: rails.id });
  // Late and still open.
  await createTask(admin.ctx, { projectId: royal.id, title: "Late doors", assigneeId: chief.user.id, dueDate: day(-2) });
  // Somebody else's work.
  await createTask(admin.ctx, { projectId: royal.id, title: "Other work", assigneeId: other.user.id });
  return { admin, chief, other, royal, lac };
}

describe("the work history of a person", () => {
  it("lists their projects, the current ones and the past ones", async () => {
    const { admin, chief, royal, lac } = await world();
    const { projects } = await getEmployeeWorkHistory(admin.ctx, chief.user.id);
    expect(projects.current).toEqual([{ projectId: royal.id, projectName: "Royal lifts", role: "chief", since: expect.any(Date), until: null }]);
    expect(projects.past).toEqual([{ projectId: lac.id, projectName: "Lac lift", role: "chief", since: expect.any(Date), until: expect.any(Date) }]);
  });

  it("counts their tasks and how often their work was approved or sent back", async () => {
    const { admin, chief, other } = await world();
    expect((await getEmployeeWorkHistory(admin.ctx, chief.user.id)).tasks).toEqual({ total: 2, completed: 1, open: 1, overdue: 1, approved: 1, rejected: 1 });
    expect((await getEmployeeWorkHistory(admin.ctx, other.user.id)).tasks).toEqual({ total: 1, completed: 0, open: 1, overdue: 0, approved: 0, rejected: 0 });
  });

  it("counts their maintenance visits and the final completions they submitted", async () => {
    const { admin, chief } = await world();
    const history = await getEmployeeWorkHistory(admin.ctx, chief.user.id);
    expect(history.visits).toEqual({ total: 0, completed: 0, open: 0, reportsApproved: 0, reportsReturned: 0 });
    expect(history.completions).toEqual({ submitted: 0, approved: 0, returned: 0 });
  });

  it("is for the people who manage employee accounts only", async () => {
    const { admin, chief, other } = await world();
    await expect(getEmployeeWorkHistory(chief.ctx, other.user.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getEmployeeWorkHistory(chief.ctx, chief.user.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getEmployeeWorkHistory(admin.ctx, "not-an-id")).rejects.toBeInstanceOf(NotFoundError);
  });
});
