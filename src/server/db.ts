import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  // One event per SQL statement, only when asked for: the tests count
  // statements with it (tests/helpers/queries.ts).
  const log = process.env.DB_QUERY_EVENTS ? [{ emit: "event" as const, level: "query" as const }] : [];
  // Each running copy of the application keeps at most this many connections,
  // plus one for live updates. Copies x (pool + 1) must stay under the
  // database's connection limit.
  const max = Number(process.env.DATABASE_POOL_MAX) || 10;
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max }), log });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// A transaction handle. Services that must join a caller's transaction accept this.
export type Tx = Prisma.TransactionClient;
