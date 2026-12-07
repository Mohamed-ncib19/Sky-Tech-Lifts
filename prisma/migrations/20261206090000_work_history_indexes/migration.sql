-- The work history of a person (CHF-09, P2-017) reads these tables by person.

-- CreateIndex
CREATE INDEX "maintenance_intervention_reports_submitted_by_idx" ON "maintenance_intervention_reports"("submitted_by");

-- CreateIndex
CREATE INDEX "project_assignments_user_history_idx" ON "project_assignments"("user_id", "assigned_at" DESC);

-- CreateIndex
CREATE INDEX "project_completion_submissions_submitted_by_idx" ON "project_completion_submissions"("submitted_by");
