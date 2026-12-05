/*
  Warnings:

  - You are about to drop the column `manager_id` on the `projects` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "projects" DROP COLUMN "manager_id";

-- CreateTable
CREATE TABLE "project_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "assignment_role" TEXT NOT NULL,
    "assigned_by" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ,
    "ended_by" UUID,
    "end_reason" TEXT,

    CONSTRAINT "project_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "project_id" UUID NOT NULL,
    "elevator_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignee_id" UUID,
    "created_by" UUID NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "start_date" DATE,
    "due_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'todo',
    "completion_pct" SMALLINT NOT NULL DEFAULT 0,
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "required_for_completion" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'comment',
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "comment_id" UUID,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "from_assignee_id" UUID,
    "to_assignee_id" UUID,
    "actor_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_assignments_user_id_idx" ON "project_assignments"("user_id") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE INDEX "project_assignments_project_id_idx" ON "project_assignments"("project_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_assignments_project_id_user_id_assignment_role_key" ON "project_assignments"("project_id", "user_id", "assignment_role") WHERE (ended_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "tasks_reference_key" ON "tasks"("reference");

-- CreateIndex
CREATE INDEX "tasks_project_id_status_idx" ON "tasks"("project_id", "status");

-- CreateIndex
CREATE INDEX "tasks_assignee_id_status_idx" ON "tasks"("assignee_id", "status");

-- CreateIndex
CREATE INDEX "tasks_due_date_idx" ON "tasks"("due_date");

-- CreateIndex
CREATE INDEX "task_comments_task_id_created_at_idx" ON "task_comments"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "task_attachments_task_id_idx" ON "task_attachments"("task_id");

-- CreateIndex
CREATE INDEX "task_attachments_file_id_idx" ON "task_attachments"("file_id");

-- CreateIndex
CREATE INDEX "task_status_history_task_id_created_at_idx" ON "task_status_history"("task_id", "created_at");

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_ended_by_fkey" FOREIGN KEY ("ended_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_elevator_id_fkey" FOREIGN KEY ("elevator_id") REFERENCES "elevators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "task_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_from_assignee_id_fkey" FOREIGN KEY ("from_assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_to_assignee_id_fkey" FOREIGN KEY ("to_assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────────── Hand-written rules (docs/DATABASE_DESIGN.md §7 and §11) ─────────────

ALTER TABLE "project_assignments"
  ADD CONSTRAINT "project_assignments_role_check"
    CHECK ("assignment_role" IN ('chief', 'manager', 'technician')),
  -- An ended assignment says who ended it; an active one has neither.
  ADD CONSTRAINT "project_assignments_end_check"
    CHECK (("ended_at" IS NULL) = ("ended_by" IS NULL));

ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_priority_check" CHECK ("priority" IN ('low', 'normal', 'high', 'urgent')),
  ADD CONSTRAINT "tasks_status_check"
    CHECK ("status" IN ('todo', 'assigned', 'in_progress', 'pending_approval', 'blocked', 'completed', 'rejected')),
  ADD CONSTRAINT "tasks_completion_pct_check" CHECK ("completion_pct" BETWEEN 0 AND 100),
  ADD CONSTRAINT "tasks_assignee_check" CHECK ("status" = 'todo' OR "assignee_id" IS NOT NULL),
  ADD CONSTRAINT "tasks_completed_pct_check" CHECK ("status" <> 'completed' OR "completion_pct" = 100);

ALTER TABLE "task_comments"
  ADD CONSTRAINT "task_comments_kind_check" CHECK ("kind" IN ('comment', 'progress_note', 'problem_report')),
  ADD CONSTRAINT "task_comments_body_check" CHECK (btrim("body") <> '');

ALTER TABLE "task_status_history"
  ADD CONSTRAINT "task_status_history_action_check"
    CHECK ("action" IN ('created', 'assigned', 'reassigned', 'started', 'progress_updated', 'blocked',
                        'unblocked', 'submitted', 'approved', 'rejected', 'resumed', 'edited')),
  -- Blocking and rejecting always say why (TSK-07, TSK-10).
  ADD CONSTRAINT "task_status_history_reason_check"
    CHECK ("action" NOT IN ('blocked', 'rejected') OR ("note" IS NOT NULL AND btrim("note") <> ''));

-- History cannot be rewritten.
CREATE TRIGGER "task_status_history_append_only"
  BEFORE UPDATE OR DELETE ON "task_status_history"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "task_status_history_no_truncate"
  BEFORE TRUNCATE ON "task_status_history"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "task_comments_append_only"
  BEFORE UPDATE OR DELETE ON "task_comments"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
CREATE TRIGGER "task_comments_no_truncate"
  BEFORE TRUNCATE ON "task_comments"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();

-- Separation of duties (TSK-08): the person a task is assigned to cannot be
-- the one who approves or rejects it, whatever the application does.
CREATE FUNCTION task_review_not_by_assignee() RETURNS trigger AS $$
DECLARE
  current_assignee uuid;
BEGIN
  IF NEW."action" IN ('approved', 'rejected') THEN
    SELECT "assignee_id" INTO current_assignee FROM "tasks" WHERE "id" = NEW."task_id";
    IF current_assignee IS NOT NULL AND current_assignee = NEW."actor_id" THEN
      RAISE EXCEPTION 'a task cannot be approved or rejected by the person it is assigned to';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "task_status_history_review_guard"
  BEFORE INSERT ON "task_status_history"
  FOR EACH ROW EXECUTE FUNCTION task_review_not_by_assignee();
