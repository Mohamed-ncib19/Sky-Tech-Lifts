-- DropIndex
DROP INDEX "maintenance_intervention_reports_one_approved";

-- DropIndex
DROP INDEX "maintenance_intervention_reports_one_open";

-- DropIndex
DROP INDEX "maintenance_interventions_one_open_per_request";

-- CreateTable
CREATE TABLE "email_config" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "smtp_host" TEXT NOT NULL,
    "smtp_port" INTEGER NOT NULL,
    "smtp_user" TEXT,
    "smtp_pass" TEXT,
    "mail_from" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "email_config_pkey" PRIMARY KEY ("id")
);
