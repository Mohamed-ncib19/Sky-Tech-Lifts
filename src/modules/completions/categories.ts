import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma, type Tx } from "@/server/db";
import { ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { isUuid, parseInput } from "@/server/validation";

// Evidence categories (CMP-05): what the photos of a final completion must
// show. Administrators name them and choose which are required.

const categorySchema = z.object({
  id: z.string().refine(isUuid, "Unknown category.").optional(),
  label: z.string().trim().min(1, "The category name is required.").max(80),
  description: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((value) => value || undefined),
  isRequired: z.boolean().default(false),
  perElevator: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type EvidenceCategoryInput = z.input<typeof categorySchema>;

const row = {
  id: true,
  key: true,
  label: true,
  description: true,
  isRequired: true,
  perElevator: true,
  isActive: true,
} as const;

const order = [{ sortOrder: "asc" }, { label: "asc" }] as const;

// Every category, switched off or not: for the people who configure, submit or review.
export async function listEvidenceCategories(ctx: AccessContext) {
  const allowed =
    can(ctx, "completion.configure_categories") || can(ctx, "completion.review") || can(ctx, "completion.submit");
  if (!allowed) throw new ForbiddenError();
  return prisma.completionEvidenceCategory.findMany({ orderBy: [...order], select: row });
}

// The categories in use, for a submission form.
export function listActiveCategories(db: Tx | typeof prisma) {
  return db.completionEvidenceCategory.findMany({ where: { isActive: true }, orderBy: [...order], select: row });
}

const keyOf = (label: string) =>
  label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

// Adds a category, or replaces the settings of an existing one. The key of a
// category never changes: earlier submissions keep pointing at the same row.
export async function saveEvidenceCategory(ctx: AccessContext, input: EvidenceCategoryInput) {
  if (!can(ctx, "completion.configure_categories")) throw new ForbiddenError();
  const { id, ...data } = parseInput(categorySchema, input);

  return prisma.$transaction(async (tx) => {
    const sameName = await tx.completionEvidenceCategory.findFirst({
      where: { label: { equals: data.label, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
      select: { id: true },
    });
    if (sameName) throw new ValidationError("category_exists", "A category with this name already exists.");

    let saved;
    if (id) {
      const current = await tx.completionEvidenceCategory.findUnique({ where: { id }, select: { id: true } });
      if (!current) throw new NotFoundError();
      saved = await tx.completionEvidenceCategory.update({
        where: { id },
        data: { ...data, description: data.description ?? null },
        select: row,
      });
    } else {
      const key = keyOf(data.label);
      if (!key) throw new ValidationError("invalid_input", "Use letters or digits in the category name.");
      if (await tx.completionEvidenceCategory.findUnique({ where: { key }, select: { id: true } })) {
        throw new ValidationError("category_exists", "A category with this name already exists.");
      }
      const last = await tx.completionEvidenceCategory.aggregate({ _max: { sortOrder: true } });
      saved = await tx.completionEvidenceCategory.create({
        data: { ...data, key, sortOrder: (last._max.sortOrder ?? 0) + 10 },
        select: row,
      });
    }
    await writeAudit(tx, {
      actorId: ctx.userId,
      action: "completion.category_saved",
      entityType: "completion_evidence_category",
      entityId: saved.id,
      changes: { label: saved.label, isRequired: saved.isRequired, perElevator: saved.perElevator, isActive: saved.isActive },
    });
    return saved;
  });
}
