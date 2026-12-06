-- Every move of a project from one stage to another (PRJ-02).

-- CreateTable
CREATE TABLE "project_stage_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "from_stage_id" UUID,
    "to_stage_id" UUID NOT NULL,
    "actor_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_stage_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_stage_history_project_id_created_at_idx" ON "project_stage_history"("project_id", "created_at");

-- AddForeignKey
ALTER TABLE "project_stage_history" ADD CONSTRAINT "project_stage_history_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_stage_history" ADD CONSTRAINT "project_stage_history_from_stage_id_fkey" FOREIGN KEY ("from_stage_id") REFERENCES "project_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_stage_history" ADD CONSTRAINT "project_stage_history_to_stage_id_fkey" FOREIGN KEY ("to_stage_id") REFERENCES "project_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_stage_history" ADD CONSTRAINT "project_stage_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand.

-- A move goes to another stage.
ALTER TABLE "project_stage_history"
  ADD CONSTRAINT "project_stage_history_move_check" CHECK ("from_stage_id" IS NULL OR "from_stage_id" <> "to_stage_id");

-- Projects that exist already get their first line: the stage they are in now.
INSERT INTO "project_stage_history" ("project_id", "from_stage_id", "to_stage_id", "actor_id", "created_at")
SELECT "id", NULL, "stage_id", "created_by", "created_at" FROM "projects";

-- The history is never rewritten.
CREATE TRIGGER "project_stage_history_append_only"
  BEFORE UPDATE OR DELETE ON "project_stage_history"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

CREATE TRIGGER "project_stage_history_no_truncate"
  BEFORE TRUNCATE ON "project_stage_history"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
