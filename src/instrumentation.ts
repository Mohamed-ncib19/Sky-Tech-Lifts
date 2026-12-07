import type { Instrumentation } from "next";

// Runs once when a server instance starts (Next.js instrumentation).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startDailyJobs } = await import("./jobs/daily");
  startDailyJobs();
}

// Every error the server catches while answering, as one JSON line on the
// error output: a log collector can count these and raise an alarm (P7-006).
// The route pattern is written, not the address asked for: an address can
// hold a secret (an invitation or reset link).
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  console.error(
    JSON.stringify({
      level: "error",
      at: new Date().toISOString(),
      message: error instanceof Error ? error.message : String(error),
      digest,
      method: request.method,
      route: context.routePath,
      kind: context.routeType,
    }),
  );
};
