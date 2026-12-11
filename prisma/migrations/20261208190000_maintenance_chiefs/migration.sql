-- Maintenance and repair chiefs: who leads a request (date, technician,
-- report approval), the chief of a contract who receives its monthly visits,
-- the project a contract follows, and the month of a monthly visit.

ALTER TABLE "maintenance_requests" ADD COLUMN "lead_id" UUID;
ALTER TABLE "maintenance_requests" ADD COLUMN "period" TEXT;
ALTER TABLE "maintenance_contracts" ADD COLUMN "lead_id" UUID;
ALTER TABLE "maintenance_contracts" ADD COLUMN "project_id" UUID;

ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_contracts" ADD CONSTRAINT "maintenance_contracts_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_contracts" ADD CONSTRAINT "maintenance_contracts_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One contract per project.
CREATE UNIQUE INDEX "maintenance_contracts_project_id_key" ON "maintenance_contracts"("project_id");
-- One monthly visit per elevator of a contract and month (NULL periods never clash).
CREATE UNIQUE INDEX "maintenance_requests_contract_id_elevator_id_period_key" ON "maintenance_requests"("contract_id", "elevator_id", "period");
CREATE INDEX "maintenance_requests_lead_id_status_idx" ON "maintenance_requests"("lead_id", "status");

-- A month written as 2026-12, and only on a visit planned under a contract.
ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_period_format"
  CHECK ("period" IS NULL OR ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' AND "contract_id" IS NOT NULL));
