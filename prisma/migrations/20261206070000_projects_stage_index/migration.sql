-- Counting the projects in each stage (settings), and "is a project in this stage".
-- CreateIndex
CREATE INDEX "projects_stage_id_idx" ON "projects"("stage_id");
