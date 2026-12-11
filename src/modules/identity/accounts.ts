import { z } from "zod";
import { ROLE_KEYS, type PermissionKey, type RoleKey } from "@/domain/permissions";
import { SERVICES, SPECIALTIES, placeInService, type Service, type Specialty } from "@/domain/services";
import { hashPassword } from "./password";
import { generateToken } from "./tokens";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { writeAudit } from "@/server/audit";

const INVITATION_VALID_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_LINK_VALID_MS = 24 * 60 * 60 * 1000;

export const passwordSchema = z
  .string()
  .min(10, "The password must have at least 10 characters.")
  .max(200, "The password is too long.");

const internalRoleSchema = z.enum(ROLE_KEYS.filter((role) => role !== "client") as [RoleKey, ...RoleKey[]]);

const profileSchema = z.object({
  fullName: z.string().trim().min(1, "The full name is required.").max(200),
  phone: z.string().trim().max(50).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  employeeCode: z.string().trim().max(50).optional(),
  hireDate: z.date().optional(),
  qualifications: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

const createEmployeeSchema = profileSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email("The email address is not valid.")),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,50}$/, "The username may contain letters, digits, dot, dash and underscore.")
    .optional(),
  roles: z.array(internalRoleSchema).min(1, "Choose at least one role."),
  // The service the person works in; a chief role fills it in when left out.
  service: z.enum(SERVICES).optional(),
  specialty: z.enum(SPECIALTIES).optional(),
  access: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("password"), password: passwordSchema }),
    z.object({ kind: z.literal("invitation") }),
  ]),
});

export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type EmployeeProfilePatch = Partial<z.input<typeof profileSchema>>;

const placementSchema = z.object({
  service: z.enum(SERVICES).nullable().optional(),
  specialty: z.enum(SPECIALTIES).nullable().optional(),
});
export type ServicePlacementInput = z.input<typeof placementSchema>;

// The service and specialty the roles allow, or a validation error.
function placement(roles: RoleKey[], asked: { service?: Service | null; specialty?: Specialty | null }) {
  const placed = placeInService(roles, asked);
  if ("error" in placed) throw new ValidationError("invalid_service", placed.error);
  return placed;
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ValidationError("invalid_input", result.error.issues[0].message);
  return result.data;
}

// ── Authorization ──

const ADMIN_ROLES: RoleKey[] = ["super_admin", "admin"];

function permissionToManage(roles: RoleKey[]): PermissionKey {
  if (roles.some((role) => ADMIN_ROLES.includes(role))) return "account.manage_admins";
  if (roles.includes("client")) return "account.manage_clients";
  return "account.manage_employees";
}

// First gate: the caller manages accounts of some kind at all.
function assertManagesAccounts(ctx: AccessContext) {
  if (!can(ctx, "account.manage_employees") && !can(ctx, "account.manage_admins")) throw new ForbiddenError();
}

// Second gate: the caller may manage accounts holding these particular roles.
function assertCanManageRoles(ctx: AccessContext, roles: RoleKey[]) {
  if (!can(ctx, permissionToManage(roles))) throw new ForbiddenError();
}

async function loadTarget(tx: Tx, userId: string) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    include: { roleAssignments: { where: { revokedAt: null }, include: { role: true } } },
  });
  if (!user) throw new NotFoundError();
  return { user, roles: user.roleAssignments.map((a) => a.role.key as RoleKey) };
}

async function revokeSessions(tx: Tx, userId: string) {
  await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

// ── Services ──

export async function createEmployee(ctx: AccessContext, rawInput: CreateEmployeeInput) {
  assertManagesAccounts(ctx);
  const input = parse(createEmployeeSchema, rawInput);
  assertCanManageRoles(ctx, input.roles);
  const placed = placement(input.roles, input);

  const passwordHash = input.access.kind === "password" ? await hashPassword(input.access.password) : null;
  const invitation = input.access.kind === "invitation" ? generateToken() : null;

  const user = await prisma.$transaction(async (tx) => {
    const taken = await tx.user.findFirst({
      where: { OR: [{ email: input.email }, ...(input.username ? [{ username: input.username }] : [])] },
      select: { email: true },
    });
    if (taken) {
      throw taken.email === input.email
        ? new ValidationError("email_taken", "An account with this email already exists.")
        : new ValidationError("username_taken", "This username is already in use.");
    }

    const created = await tx.user.create({
      data: {
        email: input.email,
        username: input.username,
        userType: "internal",
        status: passwordHash ? "active" : "invited",
        passwordHash,
        mustChangePassword: passwordHash !== null,
        createdById: ctx.userId,
      },
    });
    await tx.employeeProfile.create({
      data: {
        userId: created.id,
        fullName: input.fullName,
        phone: input.phone,
        jobTitle: input.jobTitle,
        employeeCode: input.employeeCode,
        hireDate: input.hireDate,
        qualifications: input.qualifications,
        notes: input.notes,
        service: placed.service,
        specialty: placed.specialty,
      },
    });
    const roles = await tx.role.findMany({ where: { key: { in: input.roles } } });
    await tx.userRoleAssignment.createMany({
      data: roles.map((role) => ({ userId: created.id, roleId: role.id, assignedById: ctx.userId })),
    });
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
      action: "account.created",
      entityType: "user",
      entityId: created.id,
      changes: { email: created.email, roles: input.roles, ...placed, access: input.access.kind },
    });
    return created;
  });

  return {
    user: { id: user.id, email: user.email, status: user.status },
    // Shown once to the admin; only its hash is stored.
    invitationToken: invitation?.raw,
  };
}

export async function deactivateUser(ctx: AccessContext, userId: string): Promise<void> {
  assertManagesAccounts(ctx);
  await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, userId);
    if (target.user.id === ctx.userId) {
      throw new ValidationError("cannot_deactivate_self", "You cannot deactivate your own account.");
    }
    assertCanManageRoles(ctx, target.roles);

    await tx.user.update({
      where: { id: userId },
      data: { status: "deactivated", deactivatedAt: new Date(), deactivatedById: ctx.userId },
    });
    await revokeSessions(tx, userId);
    await writeAudit(tx, { actorId: ctx.userId, action: "account.deactivated", entityType: "user", entityId: userId });
  });
}

export async function activateUser(ctx: AccessContext, userId: string): Promise<void> {
  assertManagesAccounts(ctx);
  await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, userId);
    assertCanManageRoles(ctx, target.roles);

    await tx.user.update({
      where: { id: userId },
      data: {
        // An account deactivated before its invitation was accepted has no password yet.
        status: target.user.passwordHash ? "active" : "invited",
        deactivatedAt: null,
        deactivatedById: null,
      },
    });
    await writeAudit(tx, { actorId: ctx.userId, action: "account.activated", entityType: "user", entityId: userId });
  });
}

export type ResetMode = { kind: "temporary_password"; password: string } | { kind: "reset_link" };

export async function resetCredentials(ctx: AccessContext, userId: string, mode: ResetMode) {
  assertManagesAccounts(ctx);
  const passwordHash =
    mode.kind === "temporary_password" ? await hashPassword(parse(passwordSchema, mode.password)) : null;
  const resetLink = mode.kind === "reset_link" ? generateToken() : null;

  await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, userId);
    assertCanManageRoles(ctx, target.roles);

    // Earlier invitation or reset links stop working.
    await tx.accountToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });

    if (passwordHash) {
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          mustChangePassword: true,
          status: target.user.status === "invited" ? "active" : target.user.status,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
    } else {
      await tx.user.update({ where: { id: userId }, data: { failedLoginCount: 0, lockedUntil: null } });
      await tx.accountToken.create({
        data: {
          userId,
          purpose: "password_reset",
          tokenHash: resetLink!.hash,
          expiresAt: new Date(Date.now() + RESET_LINK_VALID_MS),
          createdById: ctx.userId,
        },
      });
    }
    await revokeSessions(tx, userId);
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "account.credentials_reset",
      entityType: "user",
      entityId: userId,
      changes: { mode: mode.kind },
    });
  });

  return { resetToken: resetLink?.raw };
}

export async function updateEmployeeProfile(
  ctx: AccessContext,
  userId: string,
  rawPatch: EmployeeProfilePatch,
): Promise<void> {
  assertManagesAccounts(ctx);
  const patch = parse(profileSchema.partial(), rawPatch);

  await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, userId);
    assertCanManageRoles(ctx, target.roles);

    await tx.employeeProfile.update({ where: { userId }, data: patch });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "account.profile_updated",
      entityType: "user",
      entityId: userId,
      changes: { ...patch, hireDate: patch.hireDate?.toISOString() },
    });
  });
}

// Changes the roles of an account and, when given, the service it works in.
// Without a placement the service is kept, unless a new chief role decides it.
export async function setUserRoles(
  ctx: AccessContext,
  userId: string,
  rawRoles: RoleKey[],
  rawPlacement?: ServicePlacementInput,
): Promise<void> {
  assertManagesAccounts(ctx);
  const roles = parse(z.array(internalRoleSchema).min(1, "Choose at least one role."), rawRoles);
  const asked = rawPlacement ? parse(placementSchema, rawPlacement) : undefined;
  if (userId === ctx.userId) {
    throw new ValidationError("cannot_change_own_roles", "You cannot change your own roles.");
  }

  await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, userId);
    // A portal account holds the client role and nothing else (docs/DATABASE_DESIGN.md §4).
    if (target.user.userType === "client") {
      throw new ValidationError("client_roles_fixed", "A portal account keeps the client role. Create an employee account instead.");
    }
    // The caller must be allowed to manage both what the user is and what they would become.
    assertCanManageRoles(ctx, target.roles);
    assertCanManageRoles(ctx, roles);

    const profile = await tx.employeeProfile.findUnique({ where: { userId }, select: { service: true, specialty: true } });
    const before = { service: (profile?.service ?? null) as Service | null, specialty: (profile?.specialty ?? null) as Specialty | null };
    const placed = asked
      ? placement(roles, { service: asked.service ?? null, specialty: asked.specialty ?? null })
      : keptPlacement(roles, before);
    if (profile && (placed.service !== before.service || placed.specialty !== before.specialty)) {
      await tx.employeeProfile.update({ where: { userId }, data: placed });
    }

    const toRevoke = target.user.roleAssignments.filter((a) => !roles.includes(a.role.key as RoleKey));
    const toAdd = roles.filter((role) => !target.roles.includes(role));

    await tx.userRoleAssignment.updateMany({
      where: { id: { in: toRevoke.map((a) => a.id) } },
      data: { revokedAt: new Date(), revokedById: ctx.userId },
    });
    const newRoles = await tx.role.findMany({ where: { key: { in: toAdd } } });
    await tx.userRoleAssignment.createMany({
      data: newRoles.map((role) => ({ userId, roleId: role.id, assignedById: ctx.userId })),
    });
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "account.roles_changed",
      entityType: "user",
      entityId: userId,
      changes: { from: target.roles, to: roles, service: { from: before, to: placed } },
    });
  });
}

// The roles changed and no service was asked: the stored one stays when the
// roles still allow it, otherwise the chief role (if any) decides.
function keptPlacement(roles: RoleKey[], before: { service: Service | null; specialty: Specialty | null }) {
  const kept = placeInService(roles, before);
  if (!("error" in kept)) return kept;
  return placement(roles, {});
}

export async function listEmployees(ctx: AccessContext) {
  assertManagesAccounts(ctx);
  const users = await prisma.user.findMany({
    where: { userType: "internal" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      username: true,
      status: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      employeeProfile: { select: { fullName: true, phone: true, jobTitle: true, service: true, specialty: true } },
      roleAssignments: { where: { revokedAt: null }, select: { role: { select: { key: true } } } },
    },
  });
  return users.map(({ employeeProfile, roleAssignments, ...user }) => ({
    ...user,
    fullName: employeeProfile?.fullName ?? user.email,
    phone: employeeProfile?.phone ?? null,
    jobTitle: employeeProfile?.jobTitle ?? null,
    service: (employeeProfile?.service ?? null) as Service | null,
    specialty: (employeeProfile?.specialty ?? null) as Specialty | null,
    roles: roleAssignments.map((a) => a.role.key as RoleKey),
  }));
}

export async function getEmployee(ctx: AccessContext, userId: string) {
  assertManagesAccounts(ctx);
  const user = await prisma.user.findFirst({
    where: { id: userId, userType: "internal" },
    select: {
      id: true,
      email: true,
      username: true,
      status: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      employeeProfile: true,
      roleAssignments: { where: { revokedAt: null }, select: { role: { select: { key: true } } } },
    },
  });
  if (!user) throw new NotFoundError();
  const { employeeProfile, roleAssignments, ...rest } = user;
  return {
    ...rest,
    fullName: employeeProfile?.fullName ?? user.email,
    phone: employeeProfile?.phone ?? null,
    jobTitle: employeeProfile?.jobTitle ?? null,
    employeeCode: employeeProfile?.employeeCode ?? null,
    qualifications: employeeProfile?.qualifications ?? null,
    notes: employeeProfile?.notes ?? null,
    service: (employeeProfile?.service ?? null) as Service | null,
    specialty: (employeeProfile?.specialty ?? null) as Specialty | null,
    roles: roleAssignments.map((a) => a.role.key as RoleKey),
  };
}

// The roles the caller is allowed to hand out, for the account forms.
export function grantableRoles(ctx: AccessContext): RoleKey[] {
  const roles: RoleKey[] = [];
  if (can(ctx, "account.manage_employees")) roles.push("project_manager", "project_chief", "maintenance_chief", "repair_chief", "technician", "finance");
  if (can(ctx, "account.manage_admins")) roles.push("admin", "super_admin");
  return roles;
}
