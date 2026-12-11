import { getSession } from "@/modules/identity/session";
import { getQuote } from "@/modules/finance";
import { adminPdf } from "../../../../../_pdf/respond";
import { quotePdf } from "../../../../../_pdf/trade";

export const dynamic = "force-dynamic";

// The quote as a PDF, to print or send to the customer.
export async function GET(request: Request, { params }: RouteContext<"/admin/finance/quotes/[id]/pdf">) {
  const { id } = await params;
  return adminPdf(await getSession(), async ({ ctx, locale, t, company }) => {
    const quote = await getQuote(ctx, id);
    return { bytes: await quotePdf(quote, company, locale, t), filename: `${quote.reference}.pdf` };
  }, request);
}
