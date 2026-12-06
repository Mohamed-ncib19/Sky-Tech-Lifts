-- The activity feed (P2-019) reads the audit log by project and by date.

-- AlterTable
ALTER TABLE "audit_log" ADD COLUMN "project_id" UUID;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand: entries that exist already get their project. The table is
-- append-only; its guard is lifted for this one backfill and put back.
ALTER TABLE "audit_log" DISABLE TRIGGER "audit_log_append_only";

UPDATE "audit_log" SET "project_id" = "entity_id"
  WHERE "entity_type" = 'project' AND "entity_id" IN (SELECT "id" FROM "projects");
UPDATE "audit_log" a SET "project_id" = t."project_id"
  FROM "tasks" t WHERE a."entity_type" = 'task' AND a."entity_id" = t."id";
UPDATE "audit_log" a SET "project_id" = e."project_id"
  FROM "elevators" e WHERE a."entity_type" = 'elevator' AND a."entity_id" = e."id";
UPDATE "audit_log" a SET "project_id" = s."project_id"
  FROM "project_completion_submissions" s WHERE a."entity_type" = 'project_completion_submission' AND a."entity_id" = s."id";

ALTER TABLE "audit_log" ENABLE TRIGGER "audit_log_append_only";

-- CreateIndex
CREATE INDEX "audit_log_project_id_created_at_idx" ON "audit_log"("project_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at" DESC);
