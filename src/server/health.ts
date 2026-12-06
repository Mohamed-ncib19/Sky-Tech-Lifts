import { prisma } from "@/server/db";

// The answer to a load balancer's health check (docs/DECISIONS.md D-020): 200
// when this copy of the application reaches the database, 503 otherwise. The
// answer carries no detail: the address is open to anyone.

const TIMEOUT_MS = 2000;

export async function healthResponse(probe: () => Promise<unknown> = () => prisma.$queryRaw`SELECT 1`, timeoutMs = TIMEOUT_MS): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
  });
  let ok = true;
  try {
    await Promise.race([probe(), tooSlow]);
  } catch {
    ok = false;
  } finally {
    clearTimeout(timer);
  }
  return Response.json({ status: ok ? "ok" : "unavailable" }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
