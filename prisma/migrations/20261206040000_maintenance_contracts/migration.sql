-- Maintenance contracts and the inspections planned under them (Module H).

ALTER TABLE "maintenance_requests" ADD COLUMN     "contract_id" UUID;

CREATE TABLE "maintenance_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "customer_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "terms" TEXT,
    "ended_at" TIMESTAMPTZ,
    "ended_by" UUID,
    "end_reason" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "maintenance_contracts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "maintenance_contract_elevators" (
    "contract_id" UUID NOT NULL,
    "elevator_id" UUID NOT NULL,

    CONSTRAINT "maintenance_contract_elevators_pkey" PRIMARY KEY ("contract_id","elevator_id")
);

CREATE UNIQUE INDEX "maintenance_contracts_reference_key" ON "maintenance_contracts"("reference");
CREATE INDEX "maintenance_contracts_customer_id_idx" ON "maintenance_contracts"("customer_id");
CREATE INDEX "maintenance_contract_elevators_elevator_id_idx" ON "maintenance_contract_elevators"("elevator_id");
CREATE INDEX "maintenance_requests_contract_id_idx" ON "maintenance_requests"("contract_id");

ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "maintenance_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "maintenance_contracts" ADD CONSTRAINT "maintenance_contracts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_contracts" ADD CONSTRAINT "maintenance_contracts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_contracts" ADD CONSTRAINT "maintenance_contracts_ended_by_fkey" FOREIGN KEY ("ended_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "maintenance_contract_elevators" ADD CONSTRAINT "maintenance_contract_elevators_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "maintenance_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_contract_elevators" ADD CONSTRAINT "maintenance_contract_elevators_elevator_id_fkey" FOREIGN KEY ("elevator_id") REFERENCES "elevators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Guards the schema language cannot express ──

-- The last day is not before the first. A contract is either in force or
-- ended early, and then it says when, by whom and why.
ALTER TABLE "maintenance_contracts"
  ADD CONSTRAINT "maintenance_contracts_dates_check"
    CHECK ("end_date" IS NULL OR "end_date" >= "start_date"),
  ADD CONSTRAINT "maintenance_contracts_ended_check"
    CHECK (
      ("ended_at" IS NULL AND "ended_by" IS NULL AND "end_reason" IS NULL)
      OR ("ended_at" IS NOT NULL AND "ended_by" IS NOT NULL AND btrim("end_reason") <> '')
    );

-- A contract is never deleted.
CREATE TRIGGER maintenance_contracts_no_delete
  BEFORE DELETE ON "maintenance_contracts"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

-- A contract keeps its customer and its reference.
CREATE FUNCTION maintenance_contract_keeps_its_customer() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."customer_id" IS DISTINCT FROM OLD."customer_id"
     OR NEW."reference" IS DISTINCT FROM OLD."reference"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'maintenance_contracts: the customer and the reference cannot be changed (contract %)', OLD."reference"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_contracts_keep_customer
  BEFORE UPDATE ON "maintenance_contracts"
  FOR EACH ROW EXECUTE FUNCTION maintenance_contract_keeps_its_customer();

-- A contract covers elevators of its own customer only.
CREATE FUNCTION maintenance_contract_elevator_of_customer() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  contract_customer uuid;
  elevator_customer uuid;
BEGIN
  SELECT "customer_id" INTO contract_customer FROM "maintenance_contracts" WHERE "id" = NEW."contract_id";
  SELECT b."customer_id" INTO elevator_customer
    FROM "elevators" e JOIN "buildings" b ON b."id" = e."building_id"
    WHERE e."id" = NEW."elevator_id";
  IF contract_customer IS DISTINCT FROM elevator_customer THEN
    RAISE EXCEPTION 'maintenance_contract_elevators: the elevator does not belong to the customer of the contract'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenance_contract_elevators_of_customer
  BEFORE INSERT OR UPDATE ON "maintenance_contract_elevators"
  FOR EACH ROW EXECUTE FUNCTION maintenance_contract_elevator_of_customer();

-- A request planned by the company under a contract names that contract; no
-- other request does.
ALTER TABLE "maintenance_requests"
  ADD CONSTRAINT "maintenance_requests_contract_check"
    CHECK (("source" = 'contract') = ("contract_id" IS NOT NULL));

-- What was asked never changes: the contract a planned inspection belongs to
-- is part of it.
CREATE OR REPLACE FUNCTION maintenance_request_keeps_what_was_asked() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."preferred_date" IS DISTINCT FROM OLD."preferred_date"
     OR NEW."preferred_time" IS DISTINCT FROM OLD."preferred_time"
     OR NEW."customer_id" IS DISTINCT FROM OLD."customer_id"
     OR NEW."building_id" IS DISTINCT FROM OLD."building_id"
     OR NEW."elevator_id" IS DISTINCT FROM OLD."elevator_id"
     OR NEW."submitted_by" IS DISTINCT FROM OLD."submitted_by"
     OR NEW."reference" IS DISTINCT FROM OLD."reference"
     OR NEW."description" IS DISTINCT FROM OLD."description"
     OR NEW."source" IS DISTINCT FROM OLD."source"
     OR NEW."contract_id" IS DISTINCT FROM OLD."contract_id"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'maintenance_requests: what was asked cannot be changed (request %)', OLD."reference"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
