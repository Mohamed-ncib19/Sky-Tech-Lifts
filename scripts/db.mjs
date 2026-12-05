// Private development PostgreSQL cluster, stored in .pgdata (git-ignored).
// Uses the PostgreSQL binaries already installed on this machine (initdb, pg_ctl, psql on PATH).
// Local connections only, trust authentication. Never use this cluster for real data.
//
//   node scripts/db.mjs start   init if needed, start, create dev and test databases
//   node scripts/db.mjs stop
//   node scripts/db.mjs status
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, ".pgdata");
const logFile = path.join(dataDir, "server.log");
const port = process.env.DEV_DB_PORT ?? "5433";
const user = "elev";
const databases = ["elev_dev", "elev_test"];

function run(cmd, args, stdio = "inherit") {
  const result = spawnSync(cmd, args, { stdio, encoding: "utf8" });
  if (result.error) {
    console.error(`Cannot run ${cmd}: ${result.error.message}`);
    process.exit(1);
  }
  return result;
}

function isRunning() {
  return run("pg_ctl", ["-D", dataDir, "status"], "ignore").status === 0;
}

function psql(sql) {
  return run(
    "psql",
    ["-h", "localhost", "-p", port, "-U", user, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-tAc", sql],
    "pipe",
  );
}

function start() {
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.log("Creating development cluster in .pgdata ...");
    const init = run("initdb", ["-D", dataDir, "-U", user, "-A", "trust", "-E", "UTF8", "--locale=C"], "pipe");
    if (init.status !== 0) {
      console.error(init.stdout, init.stderr);
      process.exit(1);
    }
  }
  if (!isRunning()) {
    const started = run(
      "pg_ctl",
      ["-D", dataDir, "-l", logFile, "-o", `-p ${port} -c listen_addresses=localhost`, "-w", "start"],
      "ignore",
    );
    if (started.status !== 0) {
      console.error(`PostgreSQL did not start. See ${logFile}`);
      process.exit(1);
    }
  }
  for (const db of databases) {
    const exists = psql(`select 1 from pg_database where datname = '${db}'`);
    if (exists.status !== 0) {
      console.error(exists.stderr);
      process.exit(1);
    }
    if (exists.stdout.trim() !== "1") {
      const created = psql(`create database ${db}`);
      if (created.status !== 0) {
        console.error(created.stderr);
        process.exit(1);
      }
    }
  }
  console.log(`PostgreSQL running on localhost:${port} (databases: ${databases.join(", ")})`);
}

function stop() {
  if (!isRunning()) {
    console.log("PostgreSQL is not running.");
    return;
  }
  run("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"], "ignore");
  console.log("PostgreSQL stopped.");
}

const command = process.argv[2];
if (command === "start") start();
else if (command === "stop") stop();
else if (command === "status") console.log(isRunning() ? `running on localhost:${port}` : "stopped");
else {
  console.error("Usage: node scripts/db.mjs start|stop|status");
  process.exit(1);
}
