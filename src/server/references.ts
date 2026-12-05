import type { Tx } from "@/server/db";

// Human-readable references such as PRJ-2026-0001. The counter row is incremented
// atomically inside the creating transaction, so concurrent creations never collide.
// A rolled-back creation leaves no gap; a gap is harmless anyway.
export async function nextReference(
  tx: Tx,
  prefix: string,
  options: { year?: number; width?: number } = {},
): Promise<string> {
  const year = options.year ?? new Date().getFullYear();
  const width = options.width ?? 5;
  const rows = await tx.$queryRaw<{ last_value: number }[]>`
    INSERT INTO reference_counters (scope, year, last_value)
    VALUES (${prefix}, ${year}, 1)
    ON CONFLICT (scope, year) DO UPDATE SET last_value = reference_counters.last_value + 1
    RETURNING last_value`;
  return `${prefix}-${year}-${String(rows[0].last_value).padStart(width, "0")}`;
}
