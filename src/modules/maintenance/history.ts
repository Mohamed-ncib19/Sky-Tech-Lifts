import type { Prisma } from "@/generated/prisma/client";
import type { ReportOutcome } from "@/domain/maintenance-report";
import { clientStatus, type RequestCategory, type RequestUrgency } from "@/domain/maintenance-request";
import { clientBuildingScope, findPortalElevator } from "@/modules/customers";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { isUuid } from "@/server/validation";
import { nameOf, person, seesAllMaintenance, timeOf } from "./shared";

// Maintenance history (MHI-01..05). Nothing is stored for it: the history of
// an elevator is read from its requests, their visits and the approved
// reports, which are themselves never rewritten.

const approvedReport = {
  where: { status: "approved" },
  select: { workPerformed: true, technicalFindings: true, recommendations: true, completionStatus: true },
} as const;

const historySelect = {
  id: true,
  reference: true,
  category: true,
  urgency: true,
  status: true,
  description: true,
  preferredDate: true,
  createdAt: true,
  rejectionReason: true,
  interventions: {
    where: { status: { not: "cancelled" } },
    orderBy: [{ createdAt: "asc" }, { reference: "asc" }],
    select: {
      id: true,
      reference: true,
      status: true,
      scheduledDate: true,
      scheduledTime: true,
      endedAt: true,
      parent: { select: { reference: true } },
      assignments: { where: { endedAt: null }, select: { assignee: person } },
      reports: approvedReport,
    },
  },
} satisfies Prisma.MaintenanceRequestSelect;

const newestFirst = [{ createdAt: "desc" }, { reference: "desc" }] satisfies Prisma.MaintenanceRequestOrderByWithRelationInput[];

// Everything asked and done on one elevator, newest first, for the administration.
export async function listElevatorMaintenance(ctx: AccessContext, elevatorId: string) {
  if (!seesAllMaintenance(ctx)) throw new ForbiddenError("You may not see maintenance history.");
  if (!isUuid(elevatorId)) throw new NotFoundError();
  const rows = await prisma.maintenanceRequest.findMany({ where: { elevatorId }, orderBy: newestFirst, select: historySelect });
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    category: row.category as RequestCategory,
    urgency: row.urgency as RequestUrgency,
    status: row.status,
    description: row.description,
    preferredDate: row.preferredDate,
    createdAt: row.createdAt,
    rejectionReason: row.rejectionReason,
    visits: row.interventions.map((visit) => ({
      id: visit.id,
      reference: visit.reference,
      status: visit.status,
      scheduledDate: visit.scheduledDate,
      scheduledTime: timeOf(visit.scheduledTime),
      completedOn: visit.status === "completed" ? visit.endedAt : null,
      followUpOf: visit.parent?.reference ?? null,
      assigneeName: visit.assignments[0] ? nameOf(visit.assignments[0].assignee) : null,
      workPerformed: visit.reports[0]?.workPerformed ?? null,
      technicalFindings: visit.reports[0]?.technicalFindings ?? null,
      recommendations: visit.reports[0]?.recommendations ?? null,
      outcome: (visit.reports[0]?.completionStatus ?? null) as ReportOutcome | null,
    })),
  }));
}

// The same history as a client reads it (MHI-03): their own elevator only,
// the status in their words, the work done; no findings, no names.
export async function listPortalElevatorMaintenance(ctx: AccessContext, elevatorId: string) {
  const scope = { building: clientBuildingScope(ctx) };
  if (!isUuid(elevatorId) || !(await findPortalElevator(prisma, ctx, elevatorId))) throw new NotFoundError();
  const rows = await prisma.maintenanceRequest.findMany({ where: { elevatorId, ...scope }, orderBy: newestFirst, select: historySelect });
  return rows.map((row) => {
    const latest = row.interventions.at(-1);
    return {
      id: row.id,
      reference: row.reference,
      category: row.category as RequestCategory,
      status: clientStatus({ request: row.status, intervention: latest?.status }),
      description: row.description,
      preferredDate: row.preferredDate,
      createdAt: row.createdAt,
      appointment: latest ? { date: latest.scheduledDate, time: timeOf(latest.scheduledTime) } : null,
      visits: row.interventions
        .filter((visit) => visit.status === "completed" && visit.reports[0])
        .map((visit) => ({
          reference: visit.reference,
          completedOn: visit.endedAt,
          workPerformed: visit.reports[0].workPerformed,
          recommendations: visit.reports[0].recommendations,
          outcome: visit.reports[0].completionStatus as ReportOutcome,
        })),
    };
  });
}

// What was done before on an elevator, newest first, for the person who is
// about to work on it (MEX-01). The visit in hand is left out.
export async function earlierVisitsOn(elevatorId: string, exceptInterventionId: string) {
  const rows = await prisma.maintenanceIntervention.findMany({
    where: { status: "completed", id: { not: exceptInterventionId }, request: { elevatorId } },
    orderBy: [{ endedAt: "desc" }, { reference: "desc" }],
    take: 10,
    select: {
      id: true,
      reference: true,
      endedAt: true,
      request: { select: { reference: true, category: true } },
      reports: approvedReport,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    requestReference: row.request.reference,
    category: row.request.category as RequestCategory,
    completedOn: row.endedAt,
    workPerformed: row.reports[0]?.workPerformed ?? null,
    technicalFindings: row.reports[0]?.technicalFindings ?? null,
    recommendations: row.reports[0]?.recommendations ?? null,
    outcome: (row.reports[0]?.completionStatus ?? null) as ReportOutcome | null,
  }));
}

// Who was given the visits of a request, by whom and until when, oldest
// first. An assignment is ended, never rewritten, so this is the whole story.
export async function assignmentsOf(requestId: string) {
  const rows = await prisma.maintenanceAssignment.findMany({
    where: { intervention: { requestId } },
    orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      assignedAt: true,
      endedAt: true,
      assignee: person,
      assignedBy: person,
      intervention: { select: { reference: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    visitReference: row.intervention.reference,
    assigneeName: nameOf(row.assignee),
    assignedByName: nameOf(row.assignedBy),
    assignedAt: row.assignedAt,
    endedAt: row.endedAt,
  }));
}
