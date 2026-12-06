import { prisma } from "@/server/db";

// Counts the SQL statements a piece of code sends. The database client emits
// one event per statement when DB_QUERY_EVENTS is set (tests/helpers/env.ts).

export type SeenQuery = { query: string; params: string; durationMs: number };

type QueryEvent = { query: string; params: string; duration: number };
type Emitter = { $on(event: "query", listener: (event: QueryEvent) => void): void };

let sink: SeenQuery[] | null = null;
let attached = false;

const isControl = (query: string) => ["BEGIN", "COMMIT", "ROLLBACK", "SET ", "SHOW ", "DEALLOCATE"].some((word) => query.trimStart().toUpperCase().startsWith(word));

export async function queriesOf<T>(run: () => Promise<T>): Promise<{ result: T; queries: SeenQuery[] }> {
  if (!attached) {
    attached = true;
    (prisma as unknown as Emitter).$on("query", (event) => {
      sink?.push({ query: event.query, params: event.params, durationMs: event.duration });
    });
  }
  const seen: SeenQuery[] = [];
  sink = seen;
  try {
    const result = await run();
    return { result, queries: seen.filter((entry) => !isControl(entry.query)) };
  } finally {
    sink = null;
  }
}

export async function countQueries(run: () => Promise<unknown>): Promise<number> {
  return (await queriesOf(run)).queries.length;
}
