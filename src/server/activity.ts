import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db";

// Reads lines of the audit log for the activity feed, newest first. The audit
// log belongs to the shared kernel, so the read lives here; which lines a
// person may see is decided by the caller (the activity module) and passed in
// as the filter.

const MAX_LINES = 100;

const select = {
  id: true,
  action: true,
  entityType: true,
  changes: true,
  createdAt: true,
  actor: { select: { employeeProfile: { select: { fullName: true } }, clientUser: { select: { fullName: true } } } },
  project: { select: { id: true, name: true } },
} satisfies Prisma.AuditLogSelect;

export type AuditLine = {
  id: string;
  action: string;
  entityType: string;
  recorded: Record<string, unknown> | null;
  at: Date;
  // Nobody: something the system did by itself.
  actorName: string | null;
  project: { id: string; name: string } | null;
};

export async function readAuditLines(where: Prisma.AuditLogWhereInput, limit: number): Promise<AuditLine[]> {
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(1, Math.trunc(limit) || 1), MAX_LINES),
    select,
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    recorded: row.changes as Record<string, unknown> | null,
    at: row.createdAt,
    actorName: row.actor?.employeeProfile?.fullName ?? row.actor?.clientUser?.fullName ?? null,
    project: row.project,
  }));
}
