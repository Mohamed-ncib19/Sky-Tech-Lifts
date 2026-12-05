-- CreateTable
CREATE TABLE "client_users" (
    "user_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "position" TEXT,
    "is_primary_contact" BOOLEAN NOT NULL DEFAULT false,
    "all_buildings" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "client_users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "client_user_buildings" (
    "user_id" UUID NOT NULL,
    "building_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,

    CONSTRAINT "client_user_buildings_pkey" PRIMARY KEY ("user_id","building_id")
);

-- CreateIndex
CREATE INDEX "client_users_customer_id_idx" ON "client_users"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_users_user_id_customer_id_key" ON "client_users"("user_id", "customer_id");

-- AddForeignKey
ALTER TABLE "client_users" ADD CONSTRAINT "client_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_users" ADD CONSTRAINT "client_users_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_user_buildings" ADD CONSTRAINT "client_user_buildings_user_id_customer_id_fkey" FOREIGN KEY ("user_id", "customer_id") REFERENCES "client_users"("user_id", "customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_user_buildings" ADD CONSTRAINT "client_user_buildings_building_id_customer_id_fkey" FOREIGN KEY ("building_id", "customer_id") REFERENCES "buildings"("id", "customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Hand-written guards ─────────────

-- A client profile belongs to an account of type "client" (docs/DATABASE_DESIGN.md §4).
CREATE FUNCTION client_users_require_client_account() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT "user_type" FROM "users" WHERE "id" = NEW."user_id") IS DISTINCT FROM 'client' THEN
    RAISE EXCEPTION 'client_users: account % is not a client account', NEW."user_id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER client_users_account_type
  BEFORE INSERT OR UPDATE OF "user_id" ON "client_users"
  FOR EACH ROW EXECUTE FUNCTION client_users_require_client_account();
