-- Stock levels kept by the database, and two indexes for the audit log viewer.



-- CreateTable
CREATE TABLE "stock_levels" (
    "item_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,

    CONSTRAINT "stock_levels_pkey" PRIMARY KEY ("item_id","location_id")
);

-- CreateIndex
CREATE INDEX "audit_log_entity_type_created_at_idx" ON "audit_log"("entity_type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_log_actor_id_created_at_idx" ON "audit_log"("actor_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "stock_levels" ADD CONSTRAINT "stock_levels_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_levels" ADD CONSTRAINT "stock_levels_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "stock_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A new movement adds its quantity to the level of its item and place. Movements
-- are append-only, so this one trigger keeps the level equal to their sum.
CREATE FUNCTION apply_stock_movement() RETURNS trigger AS $$
BEGIN
  INSERT INTO "stock_levels" ("item_id", "location_id", "quantity")
  VALUES (NEW."item_id", NEW."location_id", NEW."quantity")
  ON CONFLICT ("item_id", "location_id") DO UPDATE SET "quantity" = "stock_levels"."quantity" + EXCLUDED."quantity";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "stock_movements_apply_level" AFTER INSERT ON "stock_movements"
FOR EACH ROW EXECUTE FUNCTION apply_stock_movement();

-- The movements recorded before this migration.
INSERT INTO "stock_levels" ("item_id", "location_id", "quantity")
SELECT "item_id", "location_id", sum("quantity") FROM "stock_movements" GROUP BY "item_id", "location_id";
