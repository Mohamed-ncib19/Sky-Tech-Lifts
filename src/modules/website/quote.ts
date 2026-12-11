import { z } from "zod";
import { notifyHolders } from "@/modules/notifications";
import { prisma } from "@/server/db";
import { parseInput } from "@/server/validation";

// A quote request sent from the public website. Nothing is stored apart from
// the notification it becomes: the staff who handle customers (the owner and
// the administrators) receive it in the application, and by email when they
// chose so, then answer the visitor and create the customer if it goes on.

export const QUOTE_SERVICES = ["new_installation", "modernization", "maintenance", "repair"] as const;

const SERVICE_NAMES: Record<(typeof QUOTE_SERVICES)[number], string> = {
  new_installation: "New lift installation",
  modernization: "Lift modernization",
  maintenance: "Maintenance contract",
  repair: "Repair or breakdown",
};

const quoteSchema = z.object({
  name: z.string().trim().min(2, "Give your name.").max(120),
  email: z.string().trim().toLowerCase().email("Give a valid email address.").max(200),
  service: z.enum(QUOTE_SERVICES, { message: "Choose a service." }),
  floors: z.coerce.number().int("Give a whole number of floors.").min(1, "At least one floor.").max(200).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type QuoteRequest = z.input<typeof quoteSchema>;

export async function submitQuoteRequest(input: QuoteRequest): Promise<void> {
  const quote = parseInput(quoteSchema, input);
  const body = [
    `${SERVICE_NAMES[quote.service]}${quote.floors ? `, ${quote.floors} floors` : ""}.`,
    `Reply to ${quote.name} <${quote.email}>.`,
    quote.notes ? `Notes: ${quote.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  await prisma.$transaction((tx) =>
    notifyHolders(tx, "customer.manage", {
      type: "website.quote_request",
      title: `Website quote request: ${quote.name}`,
      body,
      linkPath: "/admin/customers",
    }),
  );
}
