import { healthResponse } from "@/server/health";

// Asked by the load balancer, without signing in. Says only whether this copy
// of the application can serve.
export const dynamic = "force-dynamic";

export function GET() {
  return healthResponse();
}
