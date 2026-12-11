import { z } from "zod";
import { INSPECTION_CATEGORIES } from "@/domain/maintenance-contract";
import { REQUEST_CATEGORIES, type RequestCategory } from "@/domain/maintenance-request";
import { elevatorTypeLabel } from "@/i18n/dictionaries";
import { listActiveUserIdsWithPermission, listActiveUserIdsWithRole, listAssignableUsers } from "@/modules/identity";
import { notify } from "@/modules/notifications";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { readSetting, writeSetting } from "@/server/settings";
import { isUuid, parseInput } from "@/server/validation";
import { dayFormat, nameOf, person } from "./shared";

// The chiefs who lead maintenance work. A request given to a chief is theirs
// to plan: they confirm the date, assign the technician and approve the
// report, from the field. Planned maintenance and inspections go to
// maintenance chiefs, every other request (a breakdown, a noise, a door) to
// repair chiefs. The administration chooses a default chief of each kind,
// who receives new work, and can hand a request to another chief of the same
// kind; it keeps every right to step in. A request without a chief is
// planned by the administration, as before.

export type LeadKind = "maintenance" | "repair";
export const LEAD_KINDS: readonly LeadKind[] = ["maintenance", "repair"];

const ROLE_OF = { maintenance: "maintenance_chief", repair: "repair_chief" } as const;

export const leadKindOf = (category: string): LeadKind =>
  (INSPECTION_CATEGORIES as readonly string[]).includes(category) ? "maintenance" : "repair";

// The caller leads this work: an employee holding "maintenance.lead" to whom
// it was given.
export const leads = (ctx: AccessContext, leadId: string | null | undefined) =>
  ctx.userType === "internal" && can(ctx, "maintenance.lead") && Boolean(leadId) && leadId === ctx.userId;

// Who may give work to a chief, or change the default chiefs.
const handsOutWork = (ctx: AccessContext) =>
  ctx.userType === "internal" && (can(ctx, "maintenance.request.review") || can(ctx, "maintenance.contract.manage"));

// The chiefs of one kind: active employees with the role who hold the permission.
async function chiefIds(db: Tx, kind: LeadKind) {
  const [withRole, allowed] = await Promise.all([
    listActiveUserIdsWithRole(db, ROLE_OF[kind]),
    listActiveUserIdsWithPermission(db, "maintenance.lead"),
  ]);
  return withRole.filter((userId) => allowed.includes(userId));
}

export async function assertChief(db: Tx, kind: LeadKind, userId: string) {
  if (!isUuid(userId) || !(await chiefIds(db, kind)).includes(userId)) {
    throw new ValidationError(
      "lead_not_allowed",
      kind === "maintenance" ? "Choose an active maintenance chief." : "Choose an active repair chief.",
    );
  }
}

// The chiefs of each kind, for the pickers of the administration.
export async function listChiefs(ctx: AccessContext) {
  if (!handsOutWork(ctx)) throw new ForbiddenError("You may not give maintenance work to a chief.");
  const [maintenance, repair, people, defaults] = await Promise.all([
    chiefIds(prisma, "maintenance"),
    chiefIds(prisma, "repair"),
    listAssignableUsers(),
    Promise.all([defaultChiefId(prisma, "maintenance"), defaultChiefId(prisma, "repair")]),
  ]);
  const of = (ids: string[]) =>
    people.filter((entry) => ids.includes(entry.id)).map(({ id, fullName, jobTitle }) => ({ id, fullName, jobTitle }));
  // The default chief of each kind, preselected in the pickers.
  return { maintenance: of(maintenance), repair: of(repair), defaults: { maintenance: defaults[0], repair: defaults[1] } };
}

// ── The default chiefs ──

const KEY = "maintenance.leads";
const storedSchema = z.object({ maintenance: z.string().nullable().catch(null), repair: z.string().nullable().catch(null) }).catch({ maintenance: null, repair: null });

// The chief who receives new work of this kind, while they still are one.
export async function defaultChiefId(db: Tx, kind: LeadKind): Promise<string | null> {
  const stored = storedSchema.parse((await readSetting(KEY, db)) ?? {})[kind];
  return stored && (await chiefIds(db, kind)).includes(stored) ? stored : null;
}

// The maintenance chief who takes over a project at the end of its montage:
// the default one, or the only maintenance chief there is. Null otherwise.
export async function handOverChiefId(db: Tx): Promise<string | null> {
  const chosen = await defaultChiefId(db, "maintenance");
  if (chosen) return chosen;
  const chiefs = await chiefIds(db, "maintenance");
  return chiefs.length === 1 ? chiefs[0] : null;
}

export async function getChiefSettings(ctx: AccessContext) {
  if (!handsOutWork(ctx) || !can(ctx, "maintenance.contract.manage")) throw new ForbiddenError("You may not choose the maintenance chiefs.");
  const { defaults, ...chiefs } = await listChiefs(ctx);
  return { chiefs, defaults };
}

const settingsSchema = z.object({
  maintenance: z.string().optional(),
  repair: z.string().optional(),
});

export async function saveChiefSettings(ctx: AccessContext, rawInput: z.input<typeof settingsSchema>) {
  if (!handsOutWork(ctx) || !can(ctx, "maintenance.contract.manage")) throw new ForbiddenError("You may not choose the maintenance chiefs.");
  const input = parseInput(settingsSchema, rawInput);
  const value = { maintenance: input.maintenance || null, repair: input.repair || null };
  await prisma.$transaction(async (tx) => {
    for (const kind of LEAD_KINDS) if (value[kind]) await assertChief(tx, kind, value[kind]!);
    await writeSetting(tx, KEY, value, ctx.userId);
    await writeAudit(tx, { actorId: ctx.userId, action: "maintenance.default_chiefs_changed", entityType: "system_setting", changes: value });
  });
}

// ── What a chief is told ──

// The page a chief works from.
export const leadLink = (requestId: string) => `/field/maintenance/${requestId}`;

// Everything a chief needs to plan the visit without opening the page: the
// day, the client, the place and who to call there, the elevator.
export async function workNotice(tx: Tx, requestId: string) {
  const row = await tx.maintenanceRequest.findUnique({
    where: { id: requestId },
    select: {
      reference: true,
      category: true,
      description: true,
      preferredDate: true,
      period: true,
      customer: { select: { name: true, phone: true } },
      building: { select: { name: true, address: true, city: true, contactName: true, contactPhone: true } },
      elevator: { select: { reference: true, elevatorType: true, serialNumber: true, manufacturer: true, model: true } },
    },
  });
  if (!row) throw new NotFoundError();
  const kind = leadKindOf(row.category);
  const place = [row.building.name, row.building.address, row.building.city].filter(Boolean).join(", ");
  const contact = [row.building.contactName, row.building.contactPhone].filter(Boolean).join(", ");
  const maker = [row.elevator.manufacturer, row.elevator.model].filter(Boolean).join(" ");
  const elevator = [
    row.elevator.reference,
    elevatorTypeLabel(row.elevator.elevatorType, "en") ?? "type not given",
    `serial number ${row.elevator.serialNumber ?? "not given"}`,
    maker || null,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title: kind === "maintenance" ? `Maintenance to plan: ${row.reference}` : `Repair to lead: ${row.reference}`,
    body: [
      `${REQUEST_CATEGORIES[row.category as RequestCategory] ?? row.category}, ${kind === "maintenance" ? "planned for" : "wished for"} ${dayFormat.format(row.preferredDate)}.`,
      `Client: ${[row.customer.name, row.customer.phone].filter(Boolean).join(", ")}`,
      `Place: ${place}`,
      contact ? `On site: ${contact}` : null,
      `Elevator: ${elevator}`,
      kind === "repair" ? `Problem: ${row.description.slice(0, 300)}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

// Gives the request to its chief inside the caller's transaction: the record
// and the notice. The chief must be one of the request's kind.
export async function giveToChiefIn(
  tx: Tx,
  actorId: string | null,
  request: { id: string; category: string; leadId: string | null },
  leadId: string | null,
) {
  if (leadId === request.leadId) return;
  if (leadId) await assertChief(tx, leadKindOf(request.category), leadId);
  const moved = await tx.maintenanceRequest.updateMany({ where: { id: request.id, leadId: request.leadId }, data: { leadId } });
  if (moved.count === 0) throw new ValidationError("lead_changed", "This request was just given to someone else. Open it again.");
  // Who leads the work is the company's affair: not shown to the client.
  await tx.maintenanceEvent.create({
    data: { requestId: request.id, eventType: "lead_changed", actorId, clientVisible: false, payload: { leadId, previousLeadId: request.leadId } },
  });
  await writeAudit(tx, {
    actorId,
    action: "maintenance_request.lead_changed",
    entityType: "maintenance_request",
    entityId: request.id,
    changes: { leadId, previousLeadId: request.leadId },
  });
  if (request.leadId) {
    await notify(tx, {
      recipientIds: [request.leadId],
      type: "maintenance_request.lead_removed",
      title: "Maintenance work given to someone else",
      body: "It is no longer in your work.",
      linkPath: "/field/maintenance",
    });
  }
  if (leadId) {
    const notice = await workNotice(tx, request.id);
    await notify(tx, { recipientIds: [leadId], type: "maintenance_request.lead_given", ...notice, linkPath: leadLink(request.id) });
  }
}

const giveSchema = z.object({
  requestId: z.string().refine(isUuid, "Unknown request."),
  leadId: z.string().optional(),
});

// The administration hands an open request to a chief, to another one, or
// takes it back (no chief).
export async function setRequestLead(ctx: AccessContext, rawInput: z.input<typeof giveSchema>) {
  if (ctx.userType !== "internal" || !can(ctx, "maintenance.request.review")) {
    throw new ForbiddenError("You may not give maintenance work to a chief.");
  }
  const input = parseInput(giveSchema, rawInput);
  await prisma.$transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findUnique({
      where: { id: input.requestId },
      select: { id: true, status: true, category: true, leadId: true },
    });
    if (!request) throw new NotFoundError();
    if (request.status !== "approved") {
      throw new ValidationError("request_not_open", "Only an approved request that is not closed can be given to a chief.");
    }
    await giveToChiefIn(tx, ctx.userId, request, input.leadId || null);
  });
}

// The chief named on a request or contract, for the pages.
export const leadOf = (row: { leadId: string | null; lead: Parameters<typeof nameOf>[0] }) =>
  row.leadId ? { id: row.leadId, name: nameOf(row.lead) ?? "Unknown" } : null;
export const leadSelect = { leadId: true, lead: person } as const;
