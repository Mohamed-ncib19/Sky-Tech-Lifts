// Fills the test database with a small, realistic company for screenshots:
// people, projects in every state, tasks in every state, one completion waiting
// for review. Runs after scripts/e2e-seed.ts. Never run against real data.
import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));

async function main() {
  const { createUser, contextFor } = await import("../tests/helpers/factories");
  const { prisma } = await import("../src/server/db");
  const { createProject, assignToProject, setElevatorStatus } = await import("../src/modules/projects");
  const tasks = await import("../src/modules/tasks");
  const { submitCompletion, reviewCompletion, listEvidenceCategories } = await import("../src/modules/completions");

  const person = async (email: string, fullName: string, role: Parameters<typeof createUser>[0]["roles"][number], jobTitle: string) => {
    const user = await createUser({ roles: [role], email });
    await prisma.employeeProfile.update({ where: { userId: user.id }, data: { fullName, jobTitle } });
    return { user, ctx: await contextFor(user.id) };
  };

  const owner = await prisma.user.findUniqueOrThrow({ where: { email: "owner@e2e.test" } });
  await prisma.employeeProfile.update({ where: { userId: owner.id }, data: { fullName: "Sara Ben Ali", jobTitle: "Operations director" } });
  const admin = { user: owner, ctx: await contextFor(owner.id) };
  const reviewer = await person("admin2@e2e.test", "Mehdi Trabelsi", "admin", "Technical director");
  const chief = await person("chief@e2e.test", "Karim Jaziri", "project_chief", "Installation chief");
  const chief2 = await person("chief2@e2e.test", "Nadia Gharbi", "project_chief", "Installation chief");
  const tech = await person("tech@e2e.test", "Youssef Hamdi", "technician", "Technician");

  const project = async (name: string, customer: string, city: string, lifts: number, start: number, end: number) => {
    const created = await createProject(admin.ctx, {
      name,
      newCustomer: { name: customer, city },
      newBuilding: { name: `${customer} main building`, city },
      elevatorCount: lifts,
      startDate: day(start),
      expectedEndDate: day(end),
      contractValue: "485000.500",
    });
    const elevators = await prisma.elevator.findMany({ where: { projectId: created.id }, orderBy: { reference: "asc" } });
    return { ...created, elevators };
  };

  // 1. Active project, busy with work.
  const hotel = await project("Royal Palace Hotel lifts", "Royal Palace Hotel", "Tunis", 3, -60, 45);
  await assignToProject(admin.ctx, { projectId: hotel.id, userId: chief.user.id, role: "chief" });
  await assignToProject(admin.ctx, { projectId: hotel.id, userId: tech.user.id, role: "technician" });
  for (const lift of hotel.elevators) await setElevatorStatus(admin.ctx, { elevatorId: lift.id, status: "installation_in_progress" });
  const add = (title: string, extra: Partial<Parameters<typeof tasks.createTask>[1]> = {}) =>
    tasks.createTask(admin.ctx, { projectId: hotel.id, title, assigneeId: chief.user.id, ...extra });

  const rails = await add("Install guide rails, shaft A", { dueDate: day(3), priority: "high" });
  await tasks.startTask(chief.ctx, { taskId: rails.id });
  await tasks.reportTaskProgress(chief.ctx, {
    taskId: rails.id,
    percentage: 60,
    note: "Rails fixed on floors 1 to 6. Waiting for brackets for floors 7 to 9.",
    photos: [{ name: "rails-floor-6.png", bytes: PNG }],
  });
  const wiring = await add("Wire the cabin, elevator 1", { dueDate: day(-2) });
  await tasks.startTask(chief.ctx, { taskId: wiring.id });
  await tasks.reportTaskProgress(chief.ctx, { taskId: wiring.id, percentage: 100 - 5, note: "Cabin wired, lighting tested." });
  await tasks.completeTask(chief.ctx, { taskId: wiring.id });
  const doors = await add("Fit landing doors, floors 1 to 4", { dueDate: day(6) });
  await tasks.startTask(chief.ctx, { taskId: doors.id });
  await tasks.blockTask(chief.ctx, { taskId: doors.id, reason: "Door frames delivered in the wrong size." });
  await add("Mount the control panel", { dueDate: day(9), priority: "urgent" });
  await add("Final safety inspection", { dueDate: day(40), requiredForCompletion: true });
  await tasks.createTask(admin.ctx, { projectId: hotel.id, title: "Order replacement door frames", dueDate: day(1) });
  const pit = await tasks.createTask(admin.ctx, { projectId: hotel.id, title: "Clean the shaft pit", assigneeId: tech.user.id, requiresApproval: false });
  await tasks.startTask(tech.ctx, { taskId: pit.id });
  await tasks.completeTask(tech.ctx, { taskId: pit.id });

  // 2. Waiting for final approval.
  const finished = (await listEvidenceCategories(admin.ctx)).find((category) => category.key === "finished_installation")!;
  const report = (projectId: string) => ({
    projectId,
    completionDate: day(-1),
    description: "Both lifts installed, adjusted and handed to the building manager.",
    technicalObservations: "Load test passed at 110 %. Levelling within 3 mm on every floor.",
    workConfirmed: true,
    photos: [
      { categoryId: finished.id, name: "lobby-lift.png", bytes: PNG },
      { categoryId: finished.id, name: "machine-room.png", bytes: PNG },
    ],
  });
  const offices = await project("Harbour Offices lifts", "Harbour Offices", "Sfax", 2, -120, 5);
  await assignToProject(admin.ctx, { projectId: offices.id, userId: chief.user.id, role: "chief" });
  for (const lift of offices.elevators) await setElevatorStatus(admin.ctx, { elevatorId: lift.id, status: "installation_in_progress" });
  await submitCompletion(chief.ctx, report(offices.id));

  // 3. Completed after one return.
  const residence = await project("Lac Residence lift", "Lac Residence", "Tunis", 1, -200, -20);
  await assignToProject(admin.ctx, { projectId: residence.id, userId: chief2.user.id, role: "chief" });
  for (const lift of residence.elevators) await setElevatorStatus(admin.ctx, { elevatorId: lift.id, status: "installation_in_progress" });
  const first = await submitCompletion(chief2.ctx, report(residence.id));
  await reviewCompletion(reviewer.ctx, { submissionId: first.id, decision: "more_photos_requested", reason: "The machine room is not shown." });
  const second = await submitCompletion(chief2.ctx, { ...report(residence.id), keepPhotosOf: first.id, photos: [] });
  await reviewCompletion(reviewer.ctx, { submissionId: second.id, decision: "approved" });

  // 4. Late, nobody assigned yet.
  await project("Medina Mall escalator bank", "Medina Mall", "Sousse", 4, -150, -10);

  // 5. A client of the finished residence, with two maintenance requests.
  const { createClientUser } = await import("../src/modules/identity");
  const { submitMaintenanceRequest } = await import("../src/modules/maintenance");
  const residenceCustomer = await prisma.customer.findFirstOrThrow({ where: { name: "Lac Residence" } });
  const { user: client } = await createClientUser(admin.ctx, {
    customerId: residenceCustomer.id,
    fullName: "Leila Mansour",
    email: "client@e2e.test",
    position: "Building manager",
    access: { kind: "password", password: "Test-password-123" },
  });
  await prisma.user.update({ where: { id: client.id }, data: { mustChangePassword: false } });
  const clientCtx = await contextFor(client.id);
  await submitMaintenanceRequest(clientCtx, {
    elevatorId: residence.elevators[0].id,
    preferredDate: day(20),
    category: "preventive_maintenance",
    urgency: "low",
    description: "Yearly preventive visit before the summer season.",
  });
  await submitMaintenanceRequest(clientCtx, {
    elevatorId: residence.elevators[0].id,
    preferredDate: day(2),
    preferredTime: "09:30",
    category: "door_problem",
    urgency: "high",
    description: "The cabin doors close too fast on the ground floor and hit people entering with luggage.",
    attachments: [{ name: "ground-floor-doors.png", bytes: PNG }],
  });

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
