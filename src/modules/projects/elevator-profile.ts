import { z } from "zod";
import { ELEVATOR_TYPES } from "@/domain/elevator-types";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { projectScope } from "./scope";

// The technical profile of an elevator (Module C, P3-001): what it is, what it
// carries, and free specifications as "name: value" pairs.

const text = (max: number) => z.string().trim().max(max).optional().transform((value) => value || null);
const whole = (message: string) => z.number({ error: message }).int(message).min(0, message).max(1_000_000, message).optional();

const profileSchema = z
  .object({
    serialNumber: text(100),
    // Price before tax, as text with at most 3 decimals; empty clears it, not
    // sent leaves it as it is.
    unitPrice: z
      .union([z.string().trim().regex(/^\d{1,11}(\.\d{1,3})?$/, "The price of an elevator must be a positive amount with at most 3 decimals."), z.literal("")])
      .optional()
      .transform((value) => (value === undefined ? undefined : value || null)),
    // One of the known kinds, or empty to clear it.
    elevatorType: z
      .union([z.enum(ELEVATOR_TYPES, { error: "Choose the type of the elevator from the list." }), z.literal("")])
      .optional()
      .transform((value) => value || null),
    manufacturer: text(100),
    model: text(100),
    capacityKg: whole("The capacity in kilograms is a whole number."),
    capacityPassengers: whole("The number of passengers is a whole number."),
    floorsServed: whole("The number of floors is a whole number."),
    speedMps: z.number({ error: "The speed is a number, in metres per second." }).min(0).max(99).optional(),
    installationDate: z.date().optional(),
    warrantyStart: z.date().optional(),
    warrantyEnd: z.date().optional(),
    // One "name: value" per line.
    specifications: z.string().max(4000).optional(),
  })
  .refine((data) => !data.warrantyStart || !data.warrantyEnd || data.warrantyEnd >= data.warrantyStart, {
    message: "The warranty cannot end before it starts.",
  });
export type ElevatorProfileInput = z.input<typeof profileSchema>;

export function parseSpecifications(lines: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of (lines ?? "").split("\n")) {
    const at = line.indexOf(":");
    if (at < 1) continue;
    const name = line.slice(0, at).trim().slice(0, 80);
    const value = line.slice(at + 1).trim().slice(0, 300);
    if (name && value) result[name] = value;
  }
  return result;
}

export async function updateElevatorProfile(ctx: AccessContext, elevatorId: string, input: ElevatorProfileInput) {
  if (!can(ctx, "project.create")) throw new ForbiddenError();
  if (!isUuid(elevatorId)) throw new NotFoundError();
  const { specifications, ...data } = parseInput(profileSchema, input);
  return prisma.$transaction(async (tx) => {
    const elevator = await tx.elevator.findFirst({
      where: { id: elevatorId, OR: [{ projectId: null }, { project: projectScope(ctx) }] },
      select: { id: true, reference: true, projectId: true },
    });
    if (!elevator) throw new NotFoundError();
    await tx.elevator.update({
      where: { id: elevator.id },
      data: {
        ...data,
        capacityKg: data.capacityKg ?? null,
        capacityPassengers: data.capacityPassengers ?? null,
        floorsServed: data.floorsServed ?? null,
        speedMps: data.speedMps ?? null,
        installationDate: data.installationDate ?? null,
        warrantyStart: data.warrantyStart ?? null,
        warrantyEnd: data.warrantyEnd ?? null,
        specifications: parseSpecifications(specifications),
      },
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "elevator.updated",
      entityType: "elevator",
      entityId: elevator.id,
      projectId: elevator.projectId ?? undefined,
      changes: { reference: elevator.reference },
    });
  });
}

// Names for pickers in other modules (finance, inventory): every project that
// is not archived, for people who hold one of the given rights.
export async function listProjectOptions(ctx: AccessContext) {
  if (!can(ctx, "finance.view") && !can(ctx, "inventory.manage") && !can(ctx, "project.view_all")) throw new ForbiddenError();
  return prisma.project.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    take: 500,
    select: { id: true, name: true, reference: true, customerId: true },
  });
}

// Elevators by reference or serial number, among those the caller may see (header search).
export async function searchElevators(ctx: AccessContext, q: string, most: number) {
  if (ctx.userType !== "internal") return [];
  const { likeText } = await import("@/server/search");
  const contains = { contains: likeText(q), mode: "insensitive" as const };
  const seesAll = can(ctx, "project.view_all") || can(ctx, "maintenance.view_all") || can(ctx, "maintenance.request.review");
  const rows = await prisma.elevator.findMany({
    where: { AND: [seesAll ? {} : { project: projectScope(ctx) }, { OR: [{ reference: contains }, { serialNumber: contains }] }] },
    orderBy: { reference: "asc" },
    take: most,
    select: { id: true, reference: true, building: { select: { name: true, customer: { select: { name: true } } } } },
  });
  return rows.map((row) => ({ id: row.id, name: row.reference, detail: `${row.building.customer.name}, ${row.building.name}` }));
}
