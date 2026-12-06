
-- CreateTable
CREATE TABLE "maintenance_intervention_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "intervention_id" UUID NOT NULL,
    "version_no" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "work_performed" TEXT,
    "technical_findings" TEXT,
    "recommendations" TEXT,
    "completion_status" TEXT,
    "submitted_by" UUID,
    "submitted_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "maintenance_intervention_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_report_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "follow_up_intervention_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_report_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_intervention_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "intervention_id" UUID NOT NULL,
    "report_id" UUID,
    "file_id" UUID NOT NULL,
    "phase" TEXT NOT NULL,
    "caption" TEXT,
    "client_visible" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_intervention_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_parts_used" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "report_id" UUID NOT NULL,
    "inventory_item_id" UUID,
    "part_name" TEXT NOT NULL,
    "part_number" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unit" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_parts_used_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_intervention_reports_intervention_id_version_no_key" ON "maintenance_intervention_reports"("intervention_id", "version_no");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_report_reviews_report_id_key" ON "maintenance_report_reviews"("report_id");

-- CreateIndex
CREATE INDEX "maintenance_intervention_photos_intervention_id_idx" ON "maintenance_intervention_photos"("intervention_id");

-- CreateIndex
CREATE INDEX "maintenance_intervention_photos_file_id_idx" ON "maintenance_intervention_photos"("file_id");

-- CreateIndex
CREATE INDEX "maintenance_parts_used_report_id_idx" ON "maintenance_parts_used"("report_id");

-- AddForeignKey
ALTER TABLE "maintenance_intervention_reports" ADD CONSTRAINT "maintenance_intervention_reports_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_intervention_reports" ADD CONSTRAINT "maintenance_intervention_reports_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_report_reviews" ADD CONSTRAINT "maintenance_report_reviews_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "maintenance_intervention_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_report_reviews" ADD CONSTRAINT "maintenance_report_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_report_reviews" ADD CONSTRAINT "maintenance_report_reviews_follow_up_intervention_id_fkey" FOREIGN KEY ("follow_up_intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_intervention_photos" ADD CONSTRAINT "maintenance_intervention_photos_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "maintenance_interventions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_intervention_photos" ADD CONSTRAINT "maintenance_intervention_photos_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "maintenance_intervention_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_intervention_photos" ADD CONSTRAINT "maintenance_intervention_photos_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_intervention_photos" ADD CONSTRAINT "maintenance_intervention_photos_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_parts_used" ADD CONSTRAINT "maintenance_parts_used_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "maintenance_intervention_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────────── Hand-written guards (docs/DATABASE_DESIGN.md §8) ─────────────

ALTER TABLE "maintenance_intervention_reports"
  ADD CONSTRAINT "maintenance_intervention_reports_status_check"
    CHECK ("status" IN ('draft', 'pending_validation', 'approved', 'rejected', 'info_requested')),
  ADD CONSTRAINT "maintenance_intervention_reports_completion_status_check"
    CHECK ("completion_status" IS NULL OR "completion_status" IN ('resolved', 'partially_resolved', 'follow_up_required')),
  ADD CONSTRAINT "maintenance_intervention_reports_version_check" CHECK ("version_no" >= 1);

-- A visit has at most one report being written or waiting, and one approved.
CREATE UNIQUE INDEX "maintenance_intervention_reports_one_open"
  ON "maintenance_intervention_reports" ("intervention_id") WHERE "status" IN ('draft', 'pending_validation');
CREATE UNIQUE INDEX "maintenance_intervention_reports_one_approved"
  ON "maintenance_intervention_reports" ("intervention_id") WHERE "status" = 'approved';

-- A report is written while it is a draft. Sending it freezes what it says;
-- after that only the decision moves it, once (MEX-08, MEX-09).
CREATE FUNCTION maintenance_report_frozen_once_sent() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."intervention_id" IS DISTINCT FROM OLD."intervention_id" OR NEW."version_no" IS DISTINCT FROM OLD."version_no" THEN
    RAISE EXCEPTION 'maintenance_intervention_reports: a report keeps its visit and its version'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."status" = 'draft' THEN
    IF NEW."status" NOT IN ('draft', 'pending_validation') THEN
      RAISE EXCEPTION 'maintenance_intervention_reports: a draft can only be sent' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW."status" = 'pending_validation'
       AND (NEW."submitted_by" IS NULL OR NEW."submitted_at" IS NULL
            OR btrim(coalesce(NEW."work_performed", '')) = '' OR NEW."completion_status" IS NULL) THEN
      RAISE EXCEPTION 'maintenance_intervention_reports: a sent report needs its author, the work performed and the result'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."work_performed" IS DISTINCT FROM OLD."work_performed"
     OR NEW."technical_findings" IS DISTINCT FROM OLD."technical_findings"
     OR NEW."recommendations" IS DISTINCT FROM OLD."recommendations"
     OR NEW."completion_status" IS DISTINCT FROM OLD."completion_status"
     OR NEW."submitted_by" IS DISTINCT FROM OLD."submitted_by"
     OR NEW."submitted_at" IS DISTINCT FROM OLD."submitted_at" THEN
    RAISE EXCEPTION 'maintenance_intervention_reports: a sent report cannot be changed (version %)', OLD."version_no"
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."status" IS DISTINCT FROM OLD."status"
     AND NOT (OLD."status" = 'pending_validation' AND NEW."status" IN ('approved', 'rejected', 'info_requested')) THEN
    RAISE EXCEPTION 'maintenance_intervention_reports: a decided report keeps its decision'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_intervention_reports_frozen
  BEFORE UPDATE ON "maintenance_intervention_reports"
  FOR EACH ROW EXECUTE FUNCTION maintenance_report_frozen_once_sent();

CREATE TRIGGER maintenance_intervention_reports_no_delete
  BEFORE DELETE ON "maintenance_intervention_reports"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- Parts belong to one version and change only while it is a draft.
ALTER TABLE "maintenance_parts_used"
  ADD CONSTRAINT "maintenance_parts_used_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "maintenance_parts_used_name_check" CHECK (btrim("part_name") <> '');

CREATE FUNCTION maintenance_parts_only_on_draft() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  report_status text;
BEGIN
  SELECT "status" INTO report_status FROM "maintenance_intervention_reports"
    WHERE "id" = CASE WHEN TG_OP = 'DELETE' THEN OLD."report_id" ELSE NEW."report_id" END;
  IF report_status IS DISTINCT FROM 'draft' OR (TG_OP = 'UPDATE' AND NEW."report_id" IS DISTINCT FROM OLD."report_id") THEN
    RAISE EXCEPTION 'maintenance_parts_used: the parts of a sent report cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_parts_used_only_on_draft
  BEFORE INSERT OR UPDATE OR DELETE ON "maintenance_parts_used"
  FOR EACH ROW EXECUTE FUNCTION maintenance_parts_only_on_draft();

-- A photograph can be removed until the report that shows it is sent. Sending
-- sets report_id, once; from then on the row stays as it is.
ALTER TABLE "maintenance_intervention_photos"
  ADD CONSTRAINT "maintenance_intervention_photos_phase_check" CHECK ("phase" IN ('before', 'during', 'after'));

CREATE FUNCTION maintenance_photo_frozen_with_report() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."report_id" IS NOT NULL THEN
      RAISE EXCEPTION 'maintenance_intervention_photos: a photograph of a sent report cannot be removed'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD."report_id" IS NOT NULL
       OR NEW."intervention_id" IS DISTINCT FROM OLD."intervention_id"
       OR NEW."file_id" IS DISTINCT FROM OLD."file_id"
       OR NEW."uploaded_by" IS DISTINCT FROM OLD."uploaded_by") THEN
    RAISE EXCEPTION 'maintenance_intervention_photos: a photograph of a sent report cannot be changed'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."report_id" IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM "maintenance_intervention_reports" r
        WHERE r."id" = NEW."report_id" AND r."intervention_id" = NEW."intervention_id") THEN
    RAISE EXCEPTION 'maintenance_intervention_photos: the report belongs to another visit'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_intervention_photos_frozen
  BEFORE INSERT OR UPDATE OR DELETE ON "maintenance_intervention_photos"
  FOR EACH ROW EXECUTE FUNCTION maintenance_photo_frozen_with_report();

-- The decision on a report: one per version, append-only, on a report that
-- waits, and never by the person who sent it (MEX-10).
ALTER TABLE "maintenance_report_reviews"
  ADD CONSTRAINT "maintenance_report_reviews_decision_check"
    CHECK ("decision" IN ('approved', 'approved_with_follow_up', 'rejected', 'info_requested')),
  ADD CONSTRAINT "maintenance_report_reviews_reason_check"
    CHECK ("decision" = 'approved' OR btrim(coalesce("reason", '')) <> ''),
  ADD CONSTRAINT "maintenance_report_reviews_follow_up_check"
    CHECK (("decision" = 'approved_with_follow_up') = ("follow_up_intervention_id" IS NOT NULL));

CREATE FUNCTION maintenance_review_not_by_author() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  report record;
BEGIN
  SELECT "status", "submitted_by" INTO report FROM "maintenance_intervention_reports" WHERE "id" = NEW."report_id";
  IF report."status" IS DISTINCT FROM 'pending_validation' THEN
    RAISE EXCEPTION 'maintenance_report_reviews: only a report that waits can be decided'
      USING ERRCODE = 'check_violation';
  END IF;
  IF report."submitted_by" = NEW."reviewer_id" THEN
    RAISE EXCEPTION 'maintenance_report_reviews: the person who sent a report cannot validate it'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_report_reviews_not_by_author
  BEFORE INSERT ON "maintenance_report_reviews"
  FOR EACH ROW EXECUTE FUNCTION maintenance_review_not_by_author();

CREATE TRIGGER maintenance_report_reviews_append_only
  BEFORE UPDATE OR DELETE ON "maintenance_report_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER maintenance_report_reviews_no_truncate
  BEFORE TRUNCATE ON "maintenance_report_reviews"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
