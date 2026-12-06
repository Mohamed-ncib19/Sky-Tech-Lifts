-- AlterTable
ALTER TABLE "maintenance_events" ADD COLUMN     "intervention_id" UUID;

-- CreateTable
CREATE TABLE "maintenance_interventions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "request_id" UUID NOT NULL,
    "parent_intervention_id" UUID,
    "scheduled_date" DATE NOT NULL,
    "scheduled_time" TIME(0),
    "instructions" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "started_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "maintenance_interventions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "intervention_id" UUID NOT NULL,
    "assignee_id" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "internal_notes" TEXT,
    "ended_at" TIMESTAMPTZ,
    "ended_by" UUID,
    "end_reason" TEXT,

    CONSTRAINT "maintenance_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_schedule_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_id" UUID NOT NULL,
    "intervention_id" UUID,
    "change_type" TEXT NOT NULL,
    "previous_date" DATE,
    "previous_time" TIME(0),
    "new_date" DATE NOT NULL,
    "new_time" TIME(0),
    "reason" TEXT,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_schedule_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_interventions_reference_key" ON "maintenance_interventions"("reference");

-- CreateIndex
CREATE INDEX "maintenance_interventions_request_id_idx" ON "maintenance_interventions"("request_id");

-- CreateIndex
CREATE INDEX "maintenance_interventions_status_scheduled_date_idx" ON "maintenance_interventions"("status", "scheduled_date");

-- CreateIndex
CREATE INDEX "maintenance_assignments_assignee_id_idx" ON "maintenance_assignments"("assignee_id") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_assignment_one_active" ON "maintenance_assignments"("intervention_id") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE INDEX "maintenance_schedule_changes_request_id_created_at_idx" ON "maintenance_schedule_changes"("request_id", "created_at");

-- AddForeignKey
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "maintenance_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_parent_intervention_id_fkey" FOREIGN KEY ("parent_intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_interventions" ADD CONSTRAINT "maintenance_interventions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_assignments" ADD CONSTRAINT "maintenance_assignments_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_assignments" ADD CONSTRAINT "maintenance_assignments_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_assignments" ADD CONSTRAINT "maintenance_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_assignments" ADD CONSTRAINT "maintenance_assignments_ended_by_fkey" FOREIGN KEY ("ended_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedule_changes" ADD CONSTRAINT "maintenance_schedule_changes_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "maintenance_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedule_changes" ADD CONSTRAINT "maintenance_schedule_changes_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedule_changes" ADD CONSTRAINT "maintenance_schedule_changes_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────────── Hand-written guards (docs/DATABASE_DESIGN.md §8) ─────────────

ALTER TABLE "maintenance_interventions"
  ADD CONSTRAINT "maintenance_interventions_status_check"
    CHECK ("status" IN ('scheduled', 'assigned', 'in_progress', 'pending_admin_validation',
                        'correction_requested', 'completed', 'cancelled')),
  ADD CONSTRAINT "maintenance_interventions_priority_check"
    CHECK ("priority" IN ('low', 'normal', 'high', 'urgent'));

-- A request has at most one visit that is not finished. A follow-up visit is
-- created only after the previous one is completed.
CREATE UNIQUE INDEX "maintenance_interventions_one_open_per_request"
  ON "maintenance_interventions" ("request_id")
  WHERE "status" IN ('scheduled', 'assigned', 'in_progress', 'pending_admin_validation', 'correction_requested');

-- A visit keeps its request and its reference, and is never deleted.
CREATE FUNCTION maintenance_intervention_keeps_its_request() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."request_id" IS DISTINCT FROM OLD."request_id" OR NEW."reference" IS DISTINCT FROM OLD."reference" THEN
    RAISE EXCEPTION 'maintenance_interventions: the request and the reference cannot be changed (%)', OLD."reference"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_interventions_keep_request
  BEFORE UPDATE ON "maintenance_interventions"
  FOR EACH ROW EXECUTE FUNCTION maintenance_intervention_keeps_its_request();

CREATE TRIGGER maintenance_interventions_no_delete
  BEFORE DELETE ON "maintenance_interventions"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- An assignment is ended, never rewritten: who was assigned stays on record.
CREATE FUNCTION maintenance_assignment_only_ends() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."intervention_id" IS DISTINCT FROM OLD."intervention_id"
     OR NEW."assignee_id" IS DISTINCT FROM OLD."assignee_id"
     OR NEW."assigned_by" IS DISTINCT FROM OLD."assigned_by"
     OR NEW."assigned_at" IS DISTINCT FROM OLD."assigned_at"
     OR OLD."ended_at" IS NOT NULL THEN
    RAISE EXCEPTION 'maintenance_assignments: an assignment can only be ended, once'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_assignments_only_end
  BEFORE UPDATE ON "maintenance_assignments"
  FOR EACH ROW EXECUTE FUNCTION maintenance_assignment_only_ends();

CREATE TRIGGER maintenance_assignments_no_delete
  BEFORE DELETE ON "maintenance_assignments"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

ALTER TABLE "maintenance_schedule_changes"
  ADD CONSTRAINT "maintenance_schedule_changes_type_check"
    CHECK ("change_type" IN ('proposed', 'confirmed', 'rescheduled')),
  ADD CONSTRAINT "maintenance_schedule_changes_reason_check"
    CHECK ("change_type" <> 'rescheduled' OR btrim(coalesce("reason", '')) <> '');

-- Append-only: an earlier appointment is never overwritten (MHI-04).
CREATE TRIGGER maintenance_schedule_changes_append_only
  BEFORE UPDATE OR DELETE ON "maintenance_schedule_changes"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER maintenance_schedule_changes_no_truncate
  BEFORE TRUNCATE ON "maintenance_schedule_changes"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
