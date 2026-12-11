-- The sale price of each elevator, before tax: an invoice of the project
-- starts with one line per elevator at this price.
ALTER TABLE "elevators" ADD COLUMN "unit_price" DECIMAL(14,3);
ALTER TABLE "elevators" ADD CONSTRAINT "elevators_unit_price_not_negative" CHECK ("unit_price" IS NULL OR "unit_price" >= 0);
