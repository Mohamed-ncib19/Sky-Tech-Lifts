-- Quotes (devis), payment reminders to customers, WhatsApp notices, the
-- client's signature on a visit report and the customer's tax number.
-- Also restores three guard indexes that 20261206212309_add_email_config
-- dropped by mistake; they are now declared in schema.prisma so that Prisma
-- keeps them.

-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "tax_id" TEXT;

-- AlterTable
ALTER TABLE "maintenance_intervention_reports" ADD COLUMN     "signature_file_id" UUID,
ADD COLUMN     "signed_at" TIMESTAMPTZ,
ADD COLUMN     "signer_name" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "whatsapp_notifications" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "invoice_reminders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "to_email" TEXT,
    "to_phone" TEXT,
    "sent_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "customer_id" UUID NOT NULL,
    "project_id" UUID,
    "issue_date" DATE NOT NULL,
    "valid_until" DATE,
    "currency" TEXT NOT NULL DEFAULT 'TND',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "subtotal" DECIMAL(14,3) NOT NULL,
    "tax_total" DECIMAL(14,3) NOT NULL,
    "total" DECIMAL(14,3) NOT NULL,
    "notes" TEXT,
    "decision_note" TEXT,
    "sent_at" TIMESTAMPTZ,
    "decided_at" TIMESTAMPTZ,
    "invoice_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(14,3) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "line_total" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "quote_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_outbox" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "to_phone" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "next_attempt_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoice_reminders_invoice_id_created_at_idx" ON "invoice_reminders"("invoice_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_reminders_once_per_kind" ON "invoice_reminders"("invoice_id", "kind") WHERE (kind <> 'manual');

-- CreateIndex
CREATE UNIQUE INDEX "quotes_reference_key" ON "quotes"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_invoice_id_key" ON "quotes"("invoice_id");

-- CreateIndex
CREATE INDEX "quotes_customer_id_idx" ON "quotes"("customer_id");

-- CreateIndex
CREATE INDEX "quotes_status_issue_date_idx" ON "quotes"("status", "issue_date" DESC);

-- CreateIndex
CREATE INDEX "quote_lines_quote_id_position_idx" ON "quote_lines"("quote_id", "position");

-- CreateIndex
CREATE INDEX "whatsapp_outbox_sent_at_next_attempt_at_idx" ON "whatsapp_outbox"("sent_at", "next_attempt_at");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_intervention_reports_one_open" ON "maintenance_intervention_reports"("intervention_id") WHERE (status IN ('draft', 'pending_validation'));

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_intervention_reports_one_approved" ON "maintenance_intervention_reports"("intervention_id") WHERE (status = 'approved');

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_interventions_one_open_per_request" ON "maintenance_interventions"("request_id") WHERE (status IN ('scheduled', 'assigned', 'in_progress', 'pending_admin_validation', 'correction_requested'));

-- AddForeignKey
ALTER TABLE "maintenance_intervention_reports" ADD CONSTRAINT "maintenance_intervention_reports_signature_file_id_fkey" FOREIGN KEY ("signature_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_reminders" ADD CONSTRAINT "invoice_reminders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_reminders" ADD CONSTRAINT "invoice_reminders_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────────── Hand-written guards (docs/DATABASE_DESIGN.md §8) ─────────────

ALTER TABLE "quotes"
  ADD CONSTRAINT "quotes_status_check" CHECK ("status" IN ('draft', 'sent', 'accepted', 'declined', 'cancelled')),
  ADD CONSTRAINT "quotes_amounts_check" CHECK ("subtotal" >= 0 AND "tax_total" >= 0 AND "total" = "subtotal" + "tax_total"),
  ADD CONSTRAINT "quotes_valid_until_check" CHECK ("valid_until" IS NULL OR "valid_until" >= "issue_date"),
  -- Only an accepted quote becomes an invoice.
  ADD CONSTRAINT "quotes_invoice_only_when_accepted" CHECK ("invoice_id" IS NULL OR "status" = 'accepted');

ALTER TABLE "quote_lines"
  ADD CONSTRAINT "quote_lines_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "quote_lines_position_check" CHECK ("position" >= 1);

ALTER TABLE "invoice_reminders"
  ADD CONSTRAINT "invoice_reminders_kind_check" CHECK ("kind" IN ('due_soon', 'overdue', 'overdue_15', 'overdue_30', 'manual')),
  ADD CONSTRAINT "invoice_reminders_somewhere_check" CHECK ("to_email" IS NOT NULL OR "to_phone" IS NOT NULL);

-- A signature is a name, an image and a moment, all three or none.
ALTER TABLE "maintenance_intervention_reports"
  ADD CONSTRAINT "maintenance_intervention_reports_signature_check"
    CHECK (("signer_name" IS NULL) = ("signature_file_id" IS NULL) AND ("signer_name" IS NULL) = ("signed_at" IS NULL));

-- The signature is frozen with the rest of the report once it is sent.
CREATE OR REPLACE FUNCTION maintenance_report_frozen_once_sent() RETURNS trigger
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
     OR NEW."submitted_at" IS DISTINCT FROM OLD."submitted_at"
     OR NEW."signer_name" IS DISTINCT FROM OLD."signer_name"
     OR NEW."signature_file_id" IS DISTINCT FROM OLD."signature_file_id"
     OR NEW."signed_at" IS DISTINCT FROM OLD."signed_at" THEN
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
