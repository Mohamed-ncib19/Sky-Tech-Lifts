-- CreateTable
CREATE TABLE "completion_evidence_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "per_elevator" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "completion_evidence_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_completion_submissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "submission_no" INTEGER NOT NULL,
    "submitted_by" UUID NOT NULL,
    "submitted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completion_date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "technical_observations" TEXT NOT NULL,
    "work_confirmed" BOOLEAN NOT NULL,
    "required_categories_snapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_completion_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_completion_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "submission_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "elevator_id" UUID,
    "caption" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_completion_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_completion_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "submission_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_completion_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_completion_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "submission_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_completion_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "completion_evidence_categories_key_key" ON "completion_evidence_categories"("key");

-- CreateIndex
CREATE UNIQUE INDEX "project_completion_submissions_project_id_submission_no_key" ON "project_completion_submissions"("project_id", "submission_no");

-- CreateIndex
CREATE UNIQUE INDEX "project_completion_one_pending" ON "project_completion_submissions"("project_id") WHERE (status = 'pending_review');

-- CreateIndex
CREATE UNIQUE INDEX "project_completion_one_approved" ON "project_completion_submissions"("project_id") WHERE (status = 'approved');

-- CreateIndex
CREATE INDEX "project_completion_photos_submission_id_idx" ON "project_completion_photos"("submission_id");

-- CreateIndex
CREATE INDEX "project_completion_photos_file_id_idx" ON "project_completion_photos"("file_id");

-- CreateIndex
CREATE INDEX "project_completion_documents_submission_id_idx" ON "project_completion_documents"("submission_id");

-- CreateIndex
CREATE INDEX "project_completion_documents_file_id_idx" ON "project_completion_documents"("file_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_completion_reviews_submission_id_key" ON "project_completion_reviews"("submission_id");

-- AddForeignKey
ALTER TABLE "project_completion_submissions" ADD CONSTRAINT "project_completion_submissions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_submissions" ADD CONSTRAINT "project_completion_submissions_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_photos" ADD CONSTRAINT "project_completion_photos_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "project_completion_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_photos" ADD CONSTRAINT "project_completion_photos_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_photos" ADD CONSTRAINT "project_completion_photos_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "completion_evidence_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_photos" ADD CONSTRAINT "project_completion_photos_elevator_id_fkey" FOREIGN KEY ("elevator_id") REFERENCES "elevators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_documents" ADD CONSTRAINT "project_completion_documents_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "project_completion_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_documents" ADD CONSTRAINT "project_completion_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_reviews" ADD CONSTRAINT "project_completion_reviews_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "project_completion_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_completion_reviews" ADD CONSTRAINT "project_completion_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Hand-written rules (docs/DATABASE_DESIGN.md §7) ─────────────

ALTER TABLE "project_completion_submissions"
  ADD CONSTRAINT "project_completion_submissions_status_check"
    CHECK ("status" IN ('pending_review', 'approved', 'rejected', 'more_photos_requested', 'corrections_requested')),
  ADD CONSTRAINT "project_completion_submissions_no_check" CHECK ("submission_no" >= 1),
  -- CMP-03: a submission exists only with the explicit confirmation.
  ADD CONSTRAINT "project_completion_submissions_confirmed_check" CHECK ("work_confirmed"),
  ADD CONSTRAINT "project_completion_submissions_text_check"
    CHECK (btrim("description") <> '' AND btrim("technical_observations") <> '');

ALTER TABLE "project_completion_reviews"
  ADD CONSTRAINT "project_completion_reviews_decision_check"
    CHECK ("decision" IN ('approved', 'rejected', 'more_photos_requested', 'corrections_requested')),
  -- CMP-10: any decision other than approval carries a reason.
  ADD CONSTRAINT "project_completion_reviews_reason_check"
    CHECK ("decision" = 'approved' OR ("reason" IS NOT NULL AND btrim("reason") <> ''));

-- CMP-13, CMP-14: a submission is frozen once created. Only its status may
-- change, and only once, when it is reviewed. A correction is a new submission.
CREATE FUNCTION completion_submission_frozen() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a completion submission cannot be deleted';
  END IF;
  IF OLD."status" <> 'pending_review' THEN
    RAISE EXCEPTION 'a reviewed completion submission cannot be changed';
  END IF;
  IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status') THEN
    RAISE EXCEPTION 'only the status of a completion submission may change';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "project_completion_submissions_frozen"
  BEFORE UPDATE OR DELETE ON "project_completion_submissions"
  FOR EACH ROW EXECUTE FUNCTION completion_submission_frozen();
CREATE TRIGGER "project_completion_submissions_no_truncate"
  BEFORE TRUNCATE ON "project_completion_submissions"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

-- Photos and documents are part of the frozen submission: they are written in
-- the transaction that creates it and never added, changed or removed after.
CREATE FUNCTION completion_evidence_at_creation() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "project_completion_submissions" s
    WHERE s."id" = NEW."submission_id" AND s.xmin = pg_current_xact_id()::xid
  ) THEN
    RAISE EXCEPTION 'evidence can only be attached while its completion submission is being created';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "project_completion_photos_at_creation"
  BEFORE INSERT ON "project_completion_photos"
  FOR EACH ROW EXECUTE FUNCTION completion_evidence_at_creation();
CREATE TRIGGER "project_completion_photos_append_only"
  BEFORE UPDATE OR DELETE ON "project_completion_photos"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "project_completion_photos_no_truncate"
  BEFORE TRUNCATE ON "project_completion_photos"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "project_completion_documents_at_creation"
  BEFORE INSERT ON "project_completion_documents"
  FOR EACH ROW EXECUTE FUNCTION completion_evidence_at_creation();
CREATE TRIGGER "project_completion_documents_append_only"
  BEFORE UPDATE OR DELETE ON "project_completion_documents"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "project_completion_documents_no_truncate"
  BEFORE TRUNCATE ON "project_completion_documents"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

-- CMP-16: the person who submitted a completion cannot review it. A review is
-- written once, on a submission that is waiting for it, and never changed.
CREATE FUNCTION completion_review_guard() RETURNS trigger AS $$
DECLARE
  submission record;
BEGIN
  SELECT "submitted_by", "status" INTO submission
    FROM "project_completion_submissions" WHERE "id" = NEW."submission_id";
  IF submission."status" <> 'pending_review' THEN
    RAISE EXCEPTION 'this completion submission has already been reviewed';
  END IF;
  IF submission."submitted_by" = NEW."reviewer_id" THEN
    RAISE EXCEPTION 'a completion submission cannot be reviewed by the person who submitted it';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "project_completion_reviews_guard"
  BEFORE INSERT ON "project_completion_reviews"
  FOR EACH ROW EXECUTE FUNCTION completion_review_guard();
CREATE TRIGGER "project_completion_reviews_append_only"
  BEFORE UPDATE OR DELETE ON "project_completion_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "project_completion_reviews_no_truncate"
  BEFORE TRUNCATE ON "project_completion_reviews"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

-- CMP-01: a project enters "pending final approval" or "completed", and leaves
-- "pending final approval", only inside the completion workflow. The workflow
-- announces itself with a setting that lasts for its transaction; an ordinary
-- update of the status is refused.
CREATE FUNCTION project_completion_status_guard() RETURNS trigger AS $$
BEGIN
  IF current_setting('app.completion_workflow', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" IN ('pending_final_approval', 'completed') THEN
      RAISE EXCEPTION 'a project is completed only through the final completion workflow';
    END IF;
  ELSIF NEW."status" IS DISTINCT FROM OLD."status"
    AND (NEW."status" IN ('pending_final_approval', 'completed') OR OLD."status" = 'pending_final_approval') THEN
    RAISE EXCEPTION 'a project is completed only through the final completion workflow';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "projects_completion_status_guard"
  BEFORE INSERT OR UPDATE OF "status" ON "projects"
  FOR EACH ROW EXECUTE FUNCTION project_completion_status_guard();

-- Starting categories, taken from the examples of the specification (§2 B).
-- Administrators rename them, add others and choose which are required.
-- Only "Finished installation" starts as required (docs/ASSUMPTIONS.md A-21).
INSERT INTO "completion_evidence_categories" ("key", "label", "is_required", "sort_order", "updated_at") VALUES
  ('finished_installation', 'Finished installation', true, 10, now()),
  ('cabin', 'Cabin', false, 20, now()),
  ('landing_doors', 'Landing doors', false, 30, now()),
  ('control_panel', 'Control panel', false, 40, now()),
  ('machine_room', 'Machine room', false, 50, now());
