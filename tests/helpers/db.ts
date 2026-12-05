import { prisma } from "@/server/db";
import { syncAccessControl } from "@/modules/identity";

// Reference data that survives a reset (seeded once per test file).
const KEEP = ["_prisma_migrations", "roles", "permissions", "role_permissions", "project_stages"];

// Empties every business table. Runs with triggers disabled so append-only
// tables can be cleared here, and only here.
export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    select tablename from pg_tables where schemaname = 'public'`;
  const names = tables.map((t) => t.tablename).filter((t) => !KEEP.includes(t));
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    // DELETE is much faster than TRUNCATE for the handful of rows a test creates.
    for (const name of names) await tx.$executeRawUnsafe(`DELETE FROM "${name}"`);
    // Evidence categories are configuration that tests change: each test starts
    // again from the five seeded by the migration.
    await tx.$executeRawUnsafe(`
      INSERT INTO "completion_evidence_categories" ("key", "label", "is_required", "sort_order", "updated_at") VALUES
        ('finished_installation', 'Finished installation', true, 10, now()),
        ('cabin', 'Cabin', false, 20, now()),
        ('landing_doors', 'Landing doors', false, 30, now()),
        ('control_panel', 'Control panel', false, 40, now()),
        ('machine_room', 'Machine room', false, 50, now())`);
  });
}

// Restores roles, permissions and the default matrix.
export async function seedAccessControl() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.$executeRawUnsafe('TRUNCATE TABLE "role_permissions", "roles", "permissions" CASCADE');
  });
  await syncAccessControl(prisma);
}
