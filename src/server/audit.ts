import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import { publishLive } from "@/server/live";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string;
  // The project the change belongs to, for the project's activity feed.
  projectId?: string;
  changes?: Prisma.InputJsonValue;
};

// Written inside the same transaction as the change it describes,
// so an audit record exists if and only if the change happened.
export async function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      projectId: entry.projectId,
      changes: entry.changes ?? {},
    },
  });
  // Every audited change is also announced to open screens (src/server/live.ts).
  await publishLive(tx, { type: "changed", entity: entry.entityType });
}
