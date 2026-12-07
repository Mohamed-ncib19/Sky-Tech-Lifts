// Backup of the database and rehearsal of its restore (P7-006).
//
//   node scripts/backup.mjs backup     writes backups/elev-<time>.dump (pg_dump, custom format)
//   node scripts/backup.mjs check      restores the newest dump into a scratch database,
//                                      compares the row count of every table with the live
//                                      database, then drops the scratch database
//   node scripts/backup.mjs rehearse   backup, then check
//
// Uses pg_dump, pg_restore and psql from PATH, and DATABASE_URL (environment, else .env).
// Uploaded files (STORAGE_DIR or the bucket) are not in the dump: copy them on the same schedule.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const folder = path.join(root, "backups");
const SCRATCH = "elev_restore_check";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function databaseUrl() {
  let url = process.env.DATABASE_URL;
  const file = path.join(root, ".env");
  if (!url && existsSync(file)) {
    const line = readFileSync(file, "utf8")
      .split("\n")
      .map((text) => text.trim())
      .find((text) => text.startsWith("DATABASE_URL="));
    if (line) url = line.slice("DATABASE_URL=".length).split('"').join("");
  }
  if (!url) fail("DATABASE_URL is not set.");
  return url;
}

// The same server, another database; without the options only Prisma understands.
function onDatabase(url, name) {
  const target = new URL(url);
  if (name) target.pathname = `/${name}`;
  target.search = "";
  return target.toString();
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error) fail(`Cannot run ${command}: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} failed: ${(result.stderr ?? "").trim()}`);
  return result.stdout ?? "";
}

// "table=rows" for every table, counted exactly, in one statement.
const COUNTS =
  "SELECT table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I', table_name), false, true, '')))[1]::text " +
  "FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name";
const counts = (url) => run("psql", ["-X", "-At", "-d", url, "-c", COUNTS]).trim().split("\n").map((line) => line.trim());

const source = onDatabase(databaseUrl());

function backup() {
  mkdirSync(folder, { recursive: true });
  const stamp = new Date().toISOString().split("-").join("").split(":").join("").slice(0, 15);
  const file = path.join(folder, `elev-${stamp}.dump`);
  run("pg_dump", ["--format=custom", "--no-owner", "--file", file, "--dbname", source]);
  console.log(`Backup written: ${file}`);
}

function check() {
  const dumps = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".dump")).sort() : [];
  if (dumps.length === 0) fail("No backup found. Run: node scripts/backup.mjs backup");
  const file = path.join(folder, dumps[dumps.length - 1]);
  const admin = onDatabase(source, "postgres");
  const scratch = onDatabase(source, SCRATCH);
  // Never touches a database it did not create itself.
  if (run("psql", ["-X", "-At", "-d", admin, "-c", `SELECT 1 FROM pg_database WHERE datname = '${SCRATCH}'`]).trim()) {
    fail(`A database named ${SCRATCH} exists already. If it is a leftover, drop it yourself, then run the check again.`);
  }
  run("psql", ["-X", "-d", admin, "-c", `CREATE DATABASE ${SCRATCH}`]);
  let differences = [];
  let restored = [];
  try {
    run("pg_restore", ["--no-owner", "--exit-on-error", "--dbname", scratch, file]);
    restored = counts(scratch);
    const live = new Set(counts(source));
    differences = restored.filter((line) => !live.has(line));
    if (restored.length !== live.size) differences.push(`tables: ${restored.length} restored, ${live.size} live`);
  } finally {
    run("psql", ["-X", "-d", admin, "-c", `DROP DATABASE ${SCRATCH}`]);
  }
  const rows = restored.reduce((total, line) => total + Number(line.split("=")[1]), 0);
  console.log(`Restored ${path.basename(file)}: ${restored.length} tables, ${rows} rows.`);
  if (differences.length === 0) {
    console.log("Every table holds the same number of rows as the live database.");
    return;
  }
  console.log("Different from the live database (expected if the application wrote since the backup):");
  for (const line of differences) console.log(`  ${line}`);
  process.exitCode = 1;
}

const command = process.argv[2];
if (command === "backup") backup();
else if (command === "check") check();
else if (command === "rehearse") {
  backup();
  check();
} else fail("Usage: node scripts/backup.mjs backup | check | rehearse");
