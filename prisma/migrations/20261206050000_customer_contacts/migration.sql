-- Contact persons of a customer (CUS-01).

-- CreateTable
CREATE TABLE "customer_contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "position" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "removed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "customer_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customer_contacts_customer_id_idx" ON "customer_contacts"("customer_id");

-- One main contact per customer.
CREATE UNIQUE INDEX "customer_contacts_one_primary" ON "customer_contacts"("customer_id") WHERE (is_primary AND removed_at IS NULL);

-- AddForeignKey
ALTER TABLE "customer_contacts" ADD CONSTRAINT "customer_contacts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand: a name is never blank, and a contact is removed with
-- removed_at, never deleted.
ALTER TABLE "customer_contacts"
  ADD CONSTRAINT "customer_contacts_name_check" CHECK (btrim("full_name") <> '');

CREATE TRIGGER customer_contacts_no_delete
  BEFORE DELETE ON "customer_contacts"
  FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();
