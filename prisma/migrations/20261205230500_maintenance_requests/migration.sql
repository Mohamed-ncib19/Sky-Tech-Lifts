-- CreateTable
CREATE TABLE "maintenance_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "customer_id" UUID NOT NULL,
    "building_id" UUID NOT NULL,
    "elevator_id" UUID NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'client',
    "submitted_by" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "urgency" TEXT NOT NULL DEFAULT 'normal',
    "description" TEXT NOT NULL,
    "preferred_date" DATE NOT NULL,
    "preferred_time" TIME(0),
    "status" TEXT NOT NULL DEFAULT 'pending_admin_review',
    "rejection_reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "maintenance_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_request_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_request_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_request_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "visibility" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_request_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "actor_id" UUID,
    "client_visible" BOOLEAN NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_requests_reference_key" ON "maintenance_requests"("reference");

-- CreateIndex
CREATE INDEX "maintenance_requests_customer_id_status_idx" ON "maintenance_requests"("customer_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_requests_elevator_id_created_at_idx" ON "maintenance_requests"("elevator_id", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_requests_status_created_at_idx" ON "maintenance_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_request_attachments_request_id_idx" ON "maintenance_request_attachments"("request_id");

-- CreateIndex
CREATE INDEX "maintenance_request_attachments_file_id_idx" ON "maintenance_request_attachments"("file_id");

-- CreateIndex
CREATE INDEX "maintenance_request_messages_request_id_created_at_idx" ON "maintenance_request_messages"("request_id", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_events_request_id_created_at_idx" ON "maintenance_events"("request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "elevators_id_building_id_key" ON "elevators"("id", "building_id");

-- AddForeignKey
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_building_id_customer_id_fkey" FOREIGN KEY ("building_id", "customer_id") REFERENCES "buildings"("id", "customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_elevator_id_building_id_fkey" FOREIGN KEY ("elevator_id", "building_id") REFERENCES "elevators"("id", "building_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request_attachments" ADD CONSTRAINT "maintenance_request_attachments_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "maintenance_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request_attachments" ADD CONSTRAINT "maintenance_request_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request_attachments" ADD CONSTRAINT "maintenance_request_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request_messages" ADD CONSTRAINT "maintenance_request_messages_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "maintenance_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_request_messages" ADD CONSTRAINT "maintenance_request_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "maintenance_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_events" ADD CONSTRAINT "maintenance_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ───────────── Hand-written guards (docs/DATABASE_DESIGN.md §8) ─────────────

ALTER TABLE "maintenance_requests"
  ADD CONSTRAINT "maintenance_requests_source_check"
    CHECK ("source" IN ('client', 'admin', 'contract')),
  ADD CONSTRAINT "maintenance_requests_category_check"
    CHECK ("category" IN ('preventive_maintenance', 'inspection', 'technical_problem',
                          'malfunction', 'noise_vibration', 'door_problem', 'other')),
  ADD CONSTRAINT "maintenance_requests_urgency_check"
    CHECK ("urgency" IN ('low', 'normal', 'high', 'emergency')),
  ADD CONSTRAINT "maintenance_requests_status_check"
    CHECK ("status" IN ('pending_admin_review', 'info_requested', 'approved', 'rejected', 'cancelled', 'closed')),
  ADD CONSTRAINT "maintenance_requests_rejection_reason_check"
    CHECK ("status" <> 'rejected' OR btrim(coalesce("rejection_reason", '')) <> ''),
  ADD CONSTRAINT "maintenance_requests_description_check"
    CHECK (btrim("description") <> '');

ALTER TABLE "maintenance_request_messages"
  ADD CONSTRAINT "maintenance_request_messages_visibility_check"
    CHECK ("visibility" IN ('client', 'internal')),
  ADD CONSTRAINT "maintenance_request_messages_body_check"
    CHECK (btrim("body") <> '');

-- What the client asked for never changes (CLP-10, MRQ-11): the preferred date
-- and time, the elevator, who asked and what was described stay as submitted.
-- A confirmed appointment is a separate fact, stored with the intervention.
CREATE FUNCTION maintenance_request_keeps_what_was_asked() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."preferred_date" IS DISTINCT FROM OLD."preferred_date"
     OR NEW."preferred_time" IS DISTINCT FROM OLD."preferred_time"
     OR NEW."customer_id" IS DISTINCT FROM OLD."customer_id"
     OR NEW."building_id" IS DISTINCT FROM OLD."building_id"
     OR NEW."elevator_id" IS DISTINCT FROM OLD."elevator_id"
     OR NEW."submitted_by" IS DISTINCT FROM OLD."submitted_by"
     OR NEW."reference" IS DISTINCT FROM OLD."reference"
     OR NEW."description" IS DISTINCT FROM OLD."description"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'maintenance_requests: what was asked cannot be changed (request %)', OLD."reference"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_requests_keep_what_was_asked
  BEFORE UPDATE ON "maintenance_requests"
  FOR EACH ROW EXECUTE FUNCTION maintenance_request_keeps_what_was_asked();

CREATE TRIGGER maintenance_requests_no_delete
  BEFORE DELETE ON "maintenance_requests"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Append-only: messages, events and attachments are never edited or removed.
CREATE TRIGGER maintenance_request_messages_append_only
  BEFORE UPDATE OR DELETE ON "maintenance_request_messages"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER maintenance_request_messages_no_truncate
  BEFORE TRUNCATE ON "maintenance_request_messages"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER maintenance_events_append_only
  BEFORE UPDATE OR DELETE ON "maintenance_events"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER maintenance_events_no_truncate
  BEFORE TRUNCATE ON "maintenance_events"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER maintenance_request_attachments_append_only
  BEFORE UPDATE OR DELETE ON "maintenance_request_attachments"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
