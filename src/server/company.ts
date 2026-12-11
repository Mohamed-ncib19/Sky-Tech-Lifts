import { z } from "zod";
import { writeAudit } from "@/server/audit";
import { prisma } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { can, type AccessContext } from "@/server/policy/can";
import { parseInput } from "@/server/validation";

// The company's own details, printed at the top of quotes, invoices,
// statements and the annual report, and the language used to write to
// customers (payment reminders). Kept as one system setting.

const KEY = "company.profile";

const field = (max: number) => z.string().trim().max(max).optional().transform((value) => value || null);

const profileSchema = z.object({
  name: z.string().trim().min(1, "Give the company's name.").max(200),
  address: field(300),
  city: field(100),
  phone: field(50),
  email: field(200),
  website: field(200),
  // The matricule fiscal.
  taxId: field(50),
  // Registre de commerce.
  registry: field(80),
  bank: field(120),
  // Relevé d'identité bancaire, printed under the totals of an invoice.
  rib: field(60),
  customerLanguage: z.enum(["fr", "en"]).default("fr"),
  // Printed at the foot of every quote (validity, payment terms).
  quoteTerms: field(1500),
});
export type CompanyProfile = z.output<typeof profileSchema>;
export type CompanyProfileInput = z.input<typeof profileSchema>;

const EMPTY: CompanyProfile = {
  name: "Sky Tech Lifts",
  address: null,
  city: null,
  phone: null,
  email: null,
  website: null,
  taxId: null,
  registry: null,
  bank: null,
  rib: null,
  customerLanguage: "fr",
  quoteTerms: null,
};

// Anyone signed in may read it: it is what the company prints for its customers.
export async function getCompanyProfile(): Promise<CompanyProfile> {
  const row = await prisma.systemSetting.findUnique({ where: { key: KEY }, select: { value: true } });
  const parsed = profileSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : EMPTY;
}

export async function saveCompanyProfile(ctx: AccessContext, input: CompanyProfileInput): Promise<void> {
  if (!can(ctx, "system.settings.manage")) throw new ForbiddenError();
  const data = parseInput(profileSchema, input);
  await prisma.$transaction(async (tx) => {
    await tx.systemSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: data, updatedById: ctx.userId },
      update: { value: data, updatedById: ctx.userId },
    });
    await writeAudit(tx, { actorId: ctx.userId, action: "company_profile.updated", entityType: "system_setting", changes: { name: data.name } });
  });
}
