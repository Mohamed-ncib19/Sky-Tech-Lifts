-- A task may carry a project step: it is given to the project chief, and its
-- approval by the owner moves the project to the next step.
ALTER TABLE "tasks" ADD COLUMN "stage_id" UUID;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "project_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "tasks_project_id_stage_id_idx" ON "tasks"("project_id", "stage_id");
