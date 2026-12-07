import { listCompletionsToReview } from "@/modules/completions";
import { listProjectActivity, listRecentActivity } from "@/modules/activity";
import { getEmployeeWorkHistory } from "@/modules/dashboard";
import { createBuilding, createCustomer, getCustomer, listCustomers, listPortalBuildings } from "@/modules/customers";
import { getAdminDashboard, getAttention } from "@/modules/dashboard";
import { createClientUser, listEmployees, loadAccessContext } from "@/modules/identity";
import {
  confirmAppointment,
  createContract,
  decideMaintenanceRequest,
  getContract,
  getMaintenanceRequest,
  getMyIntervention,
  getPortalOverview,
  getPortalRequest,
  listContracts,
  listElevatorContracts,
  listElevatorMaintenance,
  listMaintenanceAssignees,
  listMaintenanceFilterOptions,
  listMaintenanceRequests,
  listMaintenanceToPlan,
  listMyInterventions,
  listPortalElevatorMaintenance,
  listPortalRequests,
  listReportsToValidate,
  listRequestsToReview,
  planInspection,
  reviewReport,
  startIntervention,
  submitMaintenanceRequest,
  submitReport,
} from "@/modules/maintenance";
import { countUnreadNotifications, listNotifications } from "@/modules/notifications";
import {
  assignToProject,
  createProject,
  getProject,
  getProjectFigures,
  listElevatorFilterOptions,
  listElevators,
  listProjectFilterOptions,
  listProjectStageHistory,
  listProjectStages,
  listProjects,
  listProjectsNeedingAttention,
  moveProjectToStage,
} from "@/modules/projects";
import {
  createTask,
  getTaskStatistics,
  listMyTasks,
  listTaskFilterOptions,
  listProjectTasks,
  listTasks,
  listTasksNeedingAttention,
  startTask,
  summarizeTasksByProject,
} from "@/modules/tasks";
import { prisma } from "@/server/db";
import type { AccessContext } from "@/server/policy/can";
import { resetDb, seedAccessControl } from "./db";
import { actor } from "./factories";

// A world with every kind of record, that can be made bigger, and every read a
// screen uses. Shared by the tests that measure reads: the number of SQL
// statements (query-budget) and the use of indexes (index-coverage).

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

type Actor = Awaited<ReturnType<typeof actor>>;
type World = {
  admin: Actor;
  owner: Actor;
  // Two stages the first project moves between: its history grows with the world.
  stageIds: string[];
  chief: Actor;
  client: AccessContext;
  customerId: string;
  firstProjectId: string;
  firstElevatorId: string;
  deepRequestId: string;
  deepVisitId: string;
  bigContractId: string;
  myVisitId: string;
  units: number;
};

export let world: World;

const ask = (elevatorId: string, description: string) =>
  submitMaintenanceRequest(world.client, { elevatorId, preferredDate: day(7), category: "door_problem", description });

async function schedule(requestId: string) {
  await decideMaintenanceRequest(world.admin.ctx, { requestId, decision: "approve" });
  return confirmAppointment(world.admin.ctx, { requestId, date: day(0), time: "10:00", assigneeId: world.chief.user.id });
}

const send = (interventionId: string, work: string) =>
  submitReport(world.chief.ctx, { interventionId, workPerformed: work, outcome: "resolved", parts: [{ name: "Belt", quantity: 1 }], endedAt: new Date() });

export async function startWorld() {
  await seedAccessControl();
  await resetDb();
  const admin = await actor("admin");
  const chief = await actor("project_chief");
  const customer = await createCustomer(admin.ctx, { name: "Big customer" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Building 0" });
  const project = await createProject(admin.ctx, { name: "Project 0", customerId: customer.id, buildingId: building.id, elevatorCount: 1 });
  await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
  const { user } = await createClientUser(admin.ctx, {
    customerId: customer.id,
    fullName: "Big contact",
    email: "contact@big.example",
    access: { kind: "password", password: "Client-initial-7" },
  });
  const client = (await loadAccessContext(prisma, user.id))!;
  const firstElevatorId = (await listPortalBuildings(client))[0].elevators[0].id;
  const owner = await actor("super_admin");
  const stageIds = (await prisma.projectStage.findMany({ orderBy: { sortOrder: "asc" }, skip: 1, take: 2, select: { id: true } })).map((stage) => stage.id);
  world = { admin, owner, stageIds, chief, client, customerId: customer.id, firstProjectId: project.id, firstElevatorId, deepRequestId: "", deepVisitId: "", bigContractId: "", myVisitId: "", units: 0 };
  // One contract under which an inspection is planned with every unit.
  world.bigContractId = (await createContract(admin.ctx, { customerId: customer.id, elevatorIds: [firstElevatorId], startDate: day(-30) })).id;

  // One request whose report goes back and forth: its versions grow with the world.
  const deep = await ask(firstElevatorId, "Deep request.");
  const deepVisit = await schedule(deep.id);
  await startIntervention(chief.ctx, deepVisit.id);
  world.deepRequestId = deep.id;
  world.deepVisitId = deepVisit.id;
  // The visit the chief opens: the history of its elevator grows with the world.
  const mine = await ask(firstElevatorId, "The chief's open visit.");
  world.myVisitId = (await schedule(mine.id)).id;
}

// Adds `count` units: a customer, a building with its project and elevator,
// tasks, and requests in every place a request can stand.
export async function growWorld(count: number) {
  const { admin, chief, client, customerId, firstProjectId, firstElevatorId } = world;
  for (let i = 0; i < count; i += 1) {
    const n = (world.units += 1);
    await createCustomer(admin.ctx, { name: `Other customer ${n}` });
    const building = await createBuilding(admin.ctx, { customerId, name: `Building ${n}` });
    const project = await createProject(admin.ctx, { name: `Project ${n}`, customerId, buildingId: building.id, elevatorCount: 1 });
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
    const elevatorId = (await listPortalBuildings(client)).find((entry) => entry.id === building.id)!.elevators[0].id;

    const started = await createTask(admin.ctx, { projectId: project.id, title: `Started ${n}`, assigneeId: chief.user.id, dueDate: day(-1) });
    await startTask(chief.ctx, { taskId: started.id });
    await createTask(admin.ctx, { projectId: firstProjectId, title: `Unassigned ${n}` });
    await moveProjectToStage(admin.ctx, { projectId: firstProjectId, stageId: world.stageIds[n % 2], note: `Move ${n}` });
    await createTask(admin.ctx, { projectId: firstProjectId, title: `Assigned ${n}`, assigneeId: chief.user.id });

    await ask(elevatorId, `Pending ${n}.`);
    await decideMaintenanceRequest(admin.ctx, { requestId: (await ask(elevatorId, `Approved ${n}.`)).id, decision: "approve" });
    await schedule((await ask(elevatorId, `Assigned ${n}.`)).id);
    const waiting = await schedule((await ask(elevatorId, `Report waiting ${n}.`)).id);
    await startIntervention(chief.ctx, waiting.id);
    await send(waiting.id, `Work waiting ${n}.`);
    const done = await schedule((await ask(firstElevatorId, `Completed ${n}.`)).id);
    await startIntervention(chief.ctx, done.id);
    await send(done.id, `Work done ${n}.`);
    await reviewReport(admin.ctx, { interventionId: done.id, decision: "approve" });

    await createContract(admin.ctx, { customerId, elevatorIds: [elevatorId, firstElevatorId], startDate: day(-n), endDate: day(365) });
    await planInspection(admin.ctx, { contractId: world.bigContractId, elevatorId: firstElevatorId, date: day(n), category: "inspection" });

    await send(world.deepVisitId, `Deep work, round ${n}.`);
    await reviewReport(admin.ctx, { interventionId: world.deepVisitId, decision: "reject", reason: `Round ${n}: say more.` });
  }
}

export function reads(): Record<string, () => Promise<unknown>> {
  const { admin, chief, client, customerId, firstProjectId, firstElevatorId, deepRequestId, myVisitId, bigContractId } = world;
  return {
    "admin: contracts": () => listContracts(admin.ctx),
    "admin: one contract with many planned visits": () => getContract(admin.ctx, bigContractId),
    "admin: contracts of an elevator": () => listElevatorContracts(admin.ctx, firstElevatorId),
    "admin: maintenance list": () => listMaintenanceRequests(admin.ctx),
    "admin: maintenance list, filtered": () => listMaintenanceRequests(admin.ctx, { state: "assigned", customerId }),
    "admin: maintenance filter options": () => listMaintenanceFilterOptions(admin.ctx),
    "admin: requests to review": () => listRequestsToReview(admin.ctx),
    "admin: maintenance to plan": () => listMaintenanceToPlan(admin.ctx),
    "admin: reports to validate": () => listReportsToValidate(admin.ctx),
    "admin: one request with many report versions": () => getMaintenanceRequest(admin.ctx, deepRequestId),
    "admin: elevator history": () => listElevatorMaintenance(admin.ctx, firstElevatorId),
    "admin: people who can carry out a visit": () => listMaintenanceAssignees(admin.ctx),
    "admin: projects": () => listProjects(admin.ctx),
    "admin: projects of one customer, on hold": () => listProjects(admin.ctx, { customerId, status: "on_hold" }),
    "admin: projects led by one person": () => listProjects(admin.ctx, { personId: chief.user.id }),
    "admin: project filter choices": () => listProjectFilterOptions(admin.ctx),
    "admin: activity of one project": () => listProjectActivity(admin.ctx, firstProjectId),
    "admin: recent activity": () => listRecentActivity(admin.ctx, 8),
    "chief: activity of one project": () => listProjectActivity(chief.ctx, firstProjectId),
    "admin: every elevator": () => listElevators(admin.ctx),
    "admin: planned elevators": () => listElevators(admin.ctx, { status: "planned" }),
    "chief: my elevators": () => listElevators(chief.ctx),
    "admin: elevator filter choices": () => listElevatorFilterOptions(admin.ctx),
    "admin: one project": () => getProject(admin.ctx, firstProjectId),
    "admin: stage history of a project": () => listProjectStageHistory(admin.ctx, firstProjectId),
    "owner: the list of stages": () => listProjectStages(world.owner.ctx),
    "admin: tasks of one project": () => listProjectTasks(admin.ctx, firstProjectId),
    "admin: all tasks": () => listTasks(admin.ctx),
    "admin: overdue tasks": () => listTasks(admin.ctx, { view: "overdue" }),
    "admin: tasks due soon": () => listTasks(admin.ctx, { view: "upcoming" }),
    "admin: tasks of one project and person": () => listTasks(admin.ctx, { projectId: firstProjectId, assigneeId: chief.user.id }),
    "admin: task filter choices": () => listTaskFilterOptions(admin.ctx),
    "admin: task figures": () => getTaskStatistics(admin.ctx),
    "admin: work history of the chief": () => getEmployeeWorkHistory(admin.ctx, chief.user.id),
    "chief: task figures": () => getTaskStatistics(chief.ctx),
    "admin: tasks needing attention": () => listTasksNeedingAttention(admin.ctx),
    "admin: task summary by project": () => summarizeTasksByProject(admin.ctx),
    "admin: projects needing attention": () => listProjectsNeedingAttention(admin.ctx),
    "admin: project figures": () => getProjectFigures(admin.ctx),
    "admin: completions to review": () => listCompletionsToReview(admin.ctx),
    "admin: customers": () => listCustomers(admin.ctx),
    "admin: one customer": () => getCustomer(admin.ctx, customerId),
    "admin: employees": () => listEmployees(admin.ctx),
    "admin: dashboard": () => getAdminDashboard(admin.ctx),
    "admin: needs you": () => getAttention(admin.ctx),
    "admin: notifications": () => listNotifications(admin.ctx),
    "admin: unread count": () => countUnreadNotifications(admin.ctx),
    "chief: my tasks": () => listMyTasks(chief.ctx),
    "chief: my interventions": () => listMyInterventions(chief.ctx),
    "chief: one intervention with elevator history": () => getMyIntervention(chief.ctx, myVisitId),
    "chief: projects": () => listProjects(chief.ctx),
    "chief: notifications": () => listNotifications(chief.ctx),
    "client: requests": () => listPortalRequests(client),
    "client: overview": () => getPortalOverview(client),
    "client: buildings": () => listPortalBuildings(client),
    "client: elevator history": () => listPortalElevatorMaintenance(client, firstElevatorId),
    "client: one request": () => getPortalRequest(client, deepRequestId),
  };
}
