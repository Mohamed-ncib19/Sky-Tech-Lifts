import { prisma } from "@/server/db";
import { syncAccessControl } from "@/server/services/access-control";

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
