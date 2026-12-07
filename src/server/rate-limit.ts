// A limit on how often one address may try something (sign-in, a reset link),
// on top of the lock of an account after repeated wrong passwords. Kept in the
// memory of each running copy: with several copies the limit applies per copy,
// which still stops a single machine guessing quickly.

type Window = { count: number; resetAt: number };

const state = globalThis as typeof globalThis & { __rateLimits?: Map<string, Window> };
const windows = (state.__rateLimits ??= new Map());
const MAX_KEYS = 10_000;

// True when the attempt is allowed; each call counts as one attempt.
export function allowAttempt(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    // Old windows are dropped before the map grows without end.
    if (windows.size >= MAX_KEYS) for (const [old, value] of windows) if (value.resetAt <= now) windows.delete(old);
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

// The caller's address as the proxy in front of the application reports it.
export function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown";
}
