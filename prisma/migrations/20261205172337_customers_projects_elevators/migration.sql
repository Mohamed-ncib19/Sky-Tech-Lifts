-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "customer_type" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buildings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "building_type" TEXT,
    "address" TEXT,
    "city" TEXT,
    "contact_name" TEXT,
    "contact_phone" TEXT,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_stages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "project_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "customer_id" UUID NOT NULL,
    "building_id" UUID NOT NULL,
    "manager_id" UUID,
    "stage_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "start_date" DATE,
    "expected_end_date" DATE,
    "contract_value" DECIMAL(14,3),
    "currency" TEXT NOT NULL DEFAULT 'TND',
    "completed_at" TIMESTAMPTZ,
    "created_by" UUID,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "elevators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "serial_number" TEXT,
    "building_id" UUID NOT NULL,
    "project_id" UUID,
    "elevator_type" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "capacity_kg" INTEGER,
    "capacity_passengers" INTEGER,
    "floors_served" INTEGER,
    "speed_mps" DECIMAL(4,2),
    "installation_date" DATE,
    "warranty_start" DATE,
    "warranty_end" DATE,
    "specifications" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'planned',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "elevators_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "buildings_customer_id_idx" ON "buildings"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "buildings_id_customer_id_key" ON "buildings"("id", "customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_stages_key_key" ON "project_stages"("key");

-- CreateIndex
CREATE UNIQUE INDEX "projects_reference_key" ON "projects"("reference");

-- CreateIndex
CREATE INDEX "projects_customer_id_idx" ON "projects"("customer_id");

-- CreateIndex
CREATE INDEX "projects_status_idx" ON "projects"("status");

-- CreateIndex
CREATE UNIQUE INDEX "elevators_reference_key" ON "elevators"("reference");

-- CreateIndex
CREATE INDEX "elevators_project_id_idx" ON "elevators"("project_id");

-- CreateIndex
CREATE INDEX "elevators_building_id_idx" ON "elevators"("building_id");

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_building_id_customer_id_fkey" FOREIGN KEY ("building_id", "customer_id") REFERENCES "buildings"("id", "customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "project_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elevators" ADD CONSTRAINT "elevators_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elevators" ADD CONSTRAINT "elevators_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────────── Hand-written guards and reference data ─────────────

ALTER TABLE "projects"
  ADD CONSTRAINT "projects_status_check"
    CHECK ("status" IN ('draft', 'active', 'on_hold', 'pending_final_approval', 'completed', 'cancelled')),
  ADD CONSTRAINT "projects_dates_check"
    CHECK ("start_date" IS NULL OR "expected_end_date" IS NULL OR "expected_end_date" >= "start_date"),
  ADD CONSTRAINT "projects_contract_value_check" CHECK ("contract_value" IS NULL OR "contract_value" >= 0);

ALTER TABLE "elevators"
  ADD CONSTRAINT "elevators_status_check"
    CHECK ("status" IN ('planned', 'in_procurement', 'manufacturing', 'ready_for_delivery',
                        'installation_in_progress', 'operational', 'under_maintenance', 'out_of_service'));

-- Default project lifecycle (specification §2 B). Stages are configurable:
-- the company's real workflow may not use all of them.
INSERT INTO "project_stages" ("key", "label", "sort_order") VALUES
  ('initial_request', 'Initial request', 10),
  ('quotation', 'Quotation and proposal', 20),
  ('contract_signed', 'Contract signed', 30),
  ('technical_study', 'Technical study', 40),
  ('procurement', 'Procurement', 50),
  ('manufacturing', 'Manufacturing', 60),
  ('delivery', 'Delivery', 70),
  ('installation', 'Installation', 80),
  ('testing_commissioning', 'Testing and commissioning', 90),
  ('final_handover', 'Final handover', 100),
  ('maintenance', 'Maintenance', 110);
