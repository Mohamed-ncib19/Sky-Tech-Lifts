-- Indexes for the reads the screens use (docs/DECISIONS.md D-020). Found by
-- tests/integration/index-coverage.test.ts: each of these reads went through a
-- whole table because no index helped.

-- The unread count in the header of every page: only unread rows are indexed.
CREATE INDEX "notifications_unread" ON "notifications"("recipient_id") WHERE (read_at IS NULL);

-- The central maintenance list: the newest requests first, read from the top.
CREATE INDEX "maintenance_requests_created_at_reference_idx" ON "maintenance_requests"("created_at" DESC, "reference" DESC);

-- The filter by building and the buildings a client may see.
CREATE INDEX "maintenance_requests_building_id_idx" ON "maintenance_requests"("building_id");

-- "My visits" (ended_at IS NULL) and everyone who ever carried out a visit.
-- Replaces the index that covered only active assignments.
DROP INDEX "maintenance_assignments_assignee_id_idx";
CREATE INDEX "maintenance_assignments_assignee_id_ended_at_idx" ON "maintenance_assignments"("assignee_id", "ended_at");

-- The assignment history of a visit.
CREATE INDEX "maintenance_assignments_intervention_id_idx" ON "maintenance_assignments"("intervention_id");

-- The lists of employees and of people who can be given work.
CREATE INDEX "users_user_type_status_idx" ON "users"("user_type", "status");

-- The figures by status on the dashboard.
CREATE INDEX "elevators_status_idx" ON "elevators"("status");
