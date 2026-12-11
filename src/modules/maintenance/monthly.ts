import { z } from "zod";
import { contractState, monthlyVisitDay, periodOf } from "@/domain/maintenance-contract";
import { listElevatorsOfCustomerIn } from "@/modules/customers";
import { listActiveUserIdsWithPermission } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import { listProjectsInMaintenance } from "@/modules/projects";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { nextReference } from "@/server/references";
import { isUuid, parseInput } from "@/server/validation";
import { assertChief, defaultChiefId, leadLink, workNotice } from "./leads";
import { startOfToday } from "./shared";

// Monthly maintenance (the "maintenance" section of the company). When an
// installation project reaches its "maintenance" stage, a maintenance
// contract is opened for its elevators and given to the default maintenance
// chief. Then, every month, each elevator of a contract that has a chief, or
// that came from a project, gets its visit: an approved request with the day,
// the place, the client and the elevator, sent to the chief, who confirms
// the date, assigns the technician and approves the report. A contract the
// administration made by hand, without a chief, is planned by hand as before.

const MONTHLY_CATEGORY = "preventive_maintenance";
// pg_try_advisory_xact_lock key of this job (one copy at a time).
const LOCK = 7_216_023;

type ContractForVisits = {
  id: string;
  reference: string;
  customerId: string;
  startDate: Date;
  leadId: string | null;
  createdById: string;
  elevators: { elevatorId: string; elevator: { buildingId: string } }[];
};

const contractForVisits = {
  id: true,
  reference: true,
  customerId: true,
  startDate: true,
  leadId: true,
  createdById: true,
  elevators: { select: { elevatorId: true, elevator: { select: { buildingId: true } } } },
} as const;

// This month's visit of every elevator of the contract that has none yet. The
// unique (contract, elevator, month) makes a second run, or a second copy of
// the server, create nothing more.
async function createMonthlyVisitsIn(tx: Tx, contract: ContractForVisits, today: Date) {
  const period = periodOf(today);
  const existing = new Set(
    (
      await tx.maintenanceRequest.findMany({
        where: { contractId: contract.id, period },
        select: { elevatorId: true },
      })
    ).map((row) => row.elevatorId),
  );
  const due = contract.elevators.filter((entry) => !existing.has(entry.elevatorId));
  if (due.length === 0) return 0;
  const day = monthlyVisitDay(contract.startDate, today);
  const planners = contract.leadId ? [] : await listActiveUserIdsWithPermission(tx, "maintenance.schedule");
  for (const entry of due) {
    const reference = await nextReference(tx, "MR", { width: 4 });
    const request = await tx.maintenanceRequest.create({
      data: {
        reference,
        customerId: contract.customerId,
        buildingId: entry.elevator.buildingId,
        elevatorId: entry.elevatorId,
        source: "contract",
        contractId: contract.id,
        period,
        leadId: contract.leadId,
        // Nobody typed it: it is the contract's, under the name of who made it.
        submittedById: contract.createdById,
        category: MONTHLY_CATEGORY,
        description: `Monthly preventive maintenance for ${period} under contract ${contract.reference}.`,
        preferredDate: day,
        status: "approved",
        events: { create: { eventType: "inspection_planned", actorId: null, clientVisible: true } },
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId: null,
      action: "maintenance_request.monthly_planned",
      entityType: "maintenance_request",
      entityId: request.id,
      changes: { reference, contractId: contract.id, elevatorId: entry.elevatorId, period, leadId: contract.leadId },
    });
    const notice = await workNotice(tx, request.id);
    await notify(tx, {
      recipientIds: contract.leadId ? [contract.leadId] : planners,
      type: "maintenance_request.monthly_planned",
      ...notice,
      linkPath: contract.leadId ? leadLink(request.id) : `/admin/maintenance/${request.id}`,
    });
  }
  return due.length;
}

// Opens the maintenance contract of a project that reached its "maintenance"
// stage, once: the project's elevators, from today, with the default
// maintenance chief; and this month's visits right away.
async function openProjectContractIn(
  tx: Tx,
  project: { id: string; reference: string; name: string; customerId: string; elevatorIds: string[] },
  actorId: string,
  today: Date,
) {
  const already = await tx.maintenanceContract.findUnique({ where: { projectId: project.id }, select: { id: true } });
  if (already) return null;
  // Only elevators of the project's customer can be under contract (the
  // database checks it as well).
  const own = new Set((await listElevatorsOfCustomerIn(tx, project.customerId)).map((elevator) => elevator.id));
  const elevatorIds = project.elevatorIds.filter((elevatorId) => own.has(elevatorId));
  if (elevatorIds.length === 0) return null;
  const leadId = await defaultChiefId(tx, "maintenance");
  const reference = await nextReference(tx, "MC", { width: 4 });
  const contract = await tx.maintenanceContract.create({
    data: {
      reference,
      customerId: project.customerId,
      projectId: project.id,
      leadId,
      startDate: today,
      terms: `Monthly maintenance after the installation project ${project.reference} (${project.name}).`,
      createdById: actorId,
      elevators: { create: elevatorIds.map((elevatorId) => ({ elevatorId })) },
    },
    select: contractForVisits,
  });
  await writeAudit(tx, {
    actorId,
    action: "maintenance_contract.opened_from_project",
    entityType: "maintenance_contract",
    entityId: contract.id,
    projectId: project.id,
    changes: { reference, projectId: project.id, elevatorIds, leadId, startDate: today.toISOString().slice(0, 10) },
  });
  if (leadId) {
    await notify(tx, {
      recipientIds: [leadId],
      type: "maintenance_contract.given",
      title: `New maintenance contract: ${reference}`,
      body: `Project ${project.reference} (${project.name}) is now in maintenance: ${elevatorIds.length} elevator(s). Their visit comes to you every month.`,
      linkPath: "/field/maintenance",
    });
  }
  await createMonthlyVisitsIn(tx, contract, today);
  return { contractId: contract.id, reference, leadId };
}

// Called after a project is moved to another stage. Does something only when
// the stage is "maintenance" and the project has no contract yet.
export async function startProjectMaintenance(ctx: AccessContext, projectId: string) {
  if (ctx.userType !== "internal" || !(can(ctx, "project.create") || can(ctx, "maintenance.contract.manage"))) {
    throw new ForbiddenError("You may not open maintenance contracts.");
  }
  if (!isUuid(projectId)) throw new NotFoundError();
  return prisma.$transaction(async (tx) => {
    const [project] = await listProjectsInMaintenance(tx, projectId);
    if (!project) return null;
    return openProjectContractIn(tx, project, ctx.userId, startOfToday());
  });
}

// The hourly job: the contracts of projects that reached "maintenance" without
// one (a move made while the server stopped half way), then this month's
// visits of every contract in force that has a chief or came from a project.
export async function runMonthlyMaintenance(today: Date = startOfToday()) {
  return prisma.$transaction(
    async (tx) => {
      const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK}) AS locked`;
      if (!locked) return { contractsOpened: 0, visitsPlanned: 0 };
      let contractsOpened = 0;
      for (const project of await listProjectsInMaintenance(tx)) {
        if (!project.movedById) continue;
        if (await openProjectContractIn(tx, project, project.movedById, today)) contractsOpened += 1;
      }
      const contracts = await tx.maintenanceContract.findMany({
        where: { endedAt: null, OR: [{ leadId: { not: null } }, { projectId: { not: null } }] },
        select: { ...contractForVisits, endDate: true, endedAt: true },
      });
      let visitsPlanned = 0;
      for (const contract of contracts) {
        if (contractState(contract, today) !== "active") continue;
        visitsPlanned += await createMonthlyVisitsIn(tx, contract, today);
      }
      return { contractsOpened, visitsPlanned };
    },
    { timeout: 60_000 },
  );
}

const contractLeadSchema = z.object({
  contractId: z.string().refine(isUuid, "Unknown contract."),
  leadId: z.string().optional(),
});

// The maintenance chief of a contract receives its next monthly visits. The
// visits already sent stay with whom they were given to; each can be handed
// over on its own page.
export async function setContractLead(ctx: AccessContext, rawInput: z.input<typeof contractLeadSchema>) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.contract.manage")) {
    throw new ForbiddenError("You may not manage maintenance contracts.");
  }
  const input = parseInput(contractLeadSchema, rawInput);
  const leadId = input.leadId || null;
  await prisma.$transaction(async (tx) => {
    const contract = await tx.maintenanceContract.findUnique({ where: { id: input.contractId }, select: { id: true, reference: true, leadId: true } });
    if (!contract) throw new NotFoundError();
    if (contract.leadId === leadId) return;
    if (leadId) await assertChief(tx, "maintenance", leadId);
    await tx.maintenanceContract.update({ where: { id: contract.id }, data: { leadId } });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "maintenance_contract.lead_changed",
      entityType: "maintenance_contract",
      entityId: contract.id,
      changes: { leadId, previousLeadId: contract.leadId },
    });
    if (leadId) {
      await notify(tx, {
        recipientIds: [leadId],
        type: "maintenance_contract.given",
        title: `Maintenance contract given to you: ${contract.reference}`,
        body: "Its visit comes to you every month.",
        linkPath: "/field/maintenance",
      });
    }
  });
}
