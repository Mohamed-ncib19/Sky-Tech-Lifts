import { getSession } from "@/modules/identity/session";
import { getCustomerStatement } from "@/modules/finance";
import { adminPdf } from "../../../../_pdf/respond";
import { statementPdf } from "../../../../_pdf/reports";

export const dynamic = "force-dynamic";

// The customer's statement of account: issued invoices, payments, what is owed.
export async function GET(request: Request, { params }: RouteContext<"/admin/customers/[id]/statement">) {
  const { id } = await params;
  return adminPdf(await getSession(), async ({ ctx, locale, t, company }) => {
    const statement = await getCustomerStatement(ctx, id);
    const day = statement.asOf.toISOString().slice(0, 10);
    return { bytes: await statementPdf(statement, company, locale, t), filename: `statement-${statement.customer.name}-${day}.pdf` };
  }, request);
}
