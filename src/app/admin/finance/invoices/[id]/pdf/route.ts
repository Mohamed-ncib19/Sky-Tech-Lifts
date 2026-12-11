import { getSession } from "@/modules/identity/session";
import { getInvoice } from "@/modules/finance";
import { adminPdf } from "../../../../../_pdf/respond";
import { invoicePdf } from "../../../../../_pdf/trade";

export const dynamic = "force-dynamic";

// The invoice as a PDF. A draft is marked as such in its title.
export async function GET(request: Request, { params }: RouteContext<"/admin/finance/invoices/[id]/pdf">) {
  const { id } = await params;
  return adminPdf(await getSession(), async ({ ctx, locale, t, company }) => {
    const invoice = await getInvoice(ctx, id);
    return { bytes: await invoicePdf(invoice, company, locale, t), filename: `${invoice.reference}.pdf` };
  }, request);
}
