import { z } from "zod";
import { findBuildingIn, findCustomerIn } from "@/modules/customers";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";
import { passwordSchema } from "./accounts";
import { hashPassword } from "./password";
import { generateToken } from "./tokens";

// Client accounts (CLP-01..03): a person of a customer who uses the portal.
// A client user belongs to exactly one customer, holds only the "client" role,
// and sees all of that customer's buildings or only the ones chosen here.

const INVITATION_VALID_MS = 7 * 24 * 60 * 60 * 1000;

const clientSchema = z.object({
  customerId: z.string().refine(isUuid, "Unknown customer."),
  fullName: z.string().trim().min(1, "The full name is required.").max(200),
  email: z.string().trim().toLowerCase().pipe(z.email("The email address is not valid.")),
  phone: z.string().trim().max(50).optional(),
  position: z.string().trim().max(100).optional(),
  // Omitted or empty: every building of the customer, including future ones.
  buildingIds: z.array(z.string().refine(isUuid, "Unknown building.")).optional(),
  access: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("password"), password: passwordSchema }),
    z.object({ kind: z.literal("invitation") }),
  ]),
});

export type ClientUserInput = z.input<typeof clientSchema>;

function assertManagesClients(ctx: AccessContext) {
  if (!can(ctx, "account.manage_clients")) throw new ForbiddenError("You may not manage client accounts.");
}

export async function createClientUser(ctx: AccessContext, rawInput: ClientUserInput) {
  assertManagesClients(ctx);
  const input = parseInput(clientSchema, rawInput);
  const buildingIds = [...new Set(input.buildingIds ?? [])];
  const passwordHash = input.access.kind === "password" ? await hashPassword(input.access.password) : null;
  const invitation = input.access.kind === "invitation" ? generateToken() : null;

  const user = await prisma.$transaction(async (tx) => {
    if (!(await findCustomerIn(tx, input.customerId))) throw new NotFoundError();

    if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
      throw new ValidationError("email_taken", "An account with this email already exists.");
    }
    for (const buildingId of buildingIds) {
      const building = await findBuildingIn(tx, buildingId);
      if (!building || building.customerId !== input.customerId) {
        throw new ValidationError("building_not_of_customer", "Choose buildings of this customer only.");
      }
    }

    const created = await tx.user.create({
      data: {
        email: input.email,
        userType: "client",
        status: passwordHash ? "active" : "invited",
        passwordHash,
        mustChangePassword: passwordHash !== null,
        createdById: ctx.userId,
      },
    });
    await tx.clientUser.create({
      data: {
        userId: created.id,
        customerId: input.customerId,
        fullName: input.fullName,
        phone: input.phone,
        position: input.position,
        allBuildings: buildingIds.length === 0,
        buildings: { create: buildingIds.map((buildingId) => ({ buildingId })) },
      },
    });
    const role = await tx.role.findUniqueOrThrow({ where: { key: "client" } });
    await tx.userRoleAssignment.create({ data: { userId: created.id, roleId: role.id, assignedById: ctx.userId } });
    if (invitation) {
      await tx.accountToken.create({
        data: {
          userId: created.id,
          purpose: "invitation",
          tokenHash: invitation.hash,
          expiresAt: new Date(Date.now() + INVITATION_VALID_MS),
          createdById: ctx.userId,
        },
      });
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "client_account.created",
      entityType: "user",
      entityId: created.id,
      changes: { email: created.email, customerId: input.customerId, buildingIds, access: input.access.kind },
    });
    return created;
  });

  return {
    user: { id: user.id, email: user.email, status: user.status },
    // Shown once to the admin; only its hash is stored.
    invitationToken: invitation?.raw,
  };
}

// The active portal users of a customer who may see one of its buildings.
// For telling the customer about something the company did on that building.
export async function listClientUserIdsForBuilding(db: Tx | typeof prisma, customerId: string, buildingId: string): Promise<string[]> {
  const rows = await db.clientUser.findMany({
    where: { customerId, user: { status: "active" }, OR: [{ allBuildings: true }, { buildings: { some: { buildingId } } }] },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}

// The client users of one customer, by name.
export async function listClientUsers(ctx: AccessContext, customerId: string) {
  assertManagesClients(ctx);
  if (!isUuid(customerId)) throw new NotFoundError();
  const rows = await prisma.clientUser.findMany({
    where: { customerId },
    orderBy: { fullName: "asc" },
    include: {
      user: { select: { email: true, status: true, lastLoginAt: true } },
      buildings: { select: { building: { select: { name: true } } }, orderBy: { building: { name: "asc" } } },
    },
  });
  return rows.map((row) => ({
    id: row.userId,
    fullName: row.fullName,
    email: row.user.email,
    phone: row.phone,
    position: row.position,
    status: row.user.status,
    lastLoginAt: row.user.lastLoginAt,
    buildings: row.allBuildings ? ("all" as const) : row.buildings.map((entry) => entry.building.name),
  }));
}
