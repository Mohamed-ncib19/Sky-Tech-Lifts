-- The first version raised SQLSTATE 23001 (restrict_violation), which database clients
-- report as a foreign-key error. Raise a plain exception so the real reason is shown.
CREATE OR REPLACE FUNCTION forbid_update_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'table "%" is append-only: % is not allowed', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;
