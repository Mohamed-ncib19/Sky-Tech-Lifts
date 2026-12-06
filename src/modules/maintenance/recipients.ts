import { listClientUserIdsForBuilding } from "@/modules/identity";
import type { Tx } from "@/server/db";

// Who is told, on the client's side, about a request: the person who sent it,
// or, when the company planned the visit itself (an inspection under a
// contract), the customer's portal users who may see that building.
export async function clientRecipientsOf(tx: Tx, requestId: string): Promise<string[]> {
  const request = await tx.maintenanceRequest.findUnique({
    where: { id: requestId },
    select: { source: true, submittedById: true, customerId: true, buildingId: true },
  });
  if (!request) return [];
  if (request.source === "client") return [request.submittedById];
  return listClientUserIdsForBuilding(tx, request.customerId, request.buildingId);
}
