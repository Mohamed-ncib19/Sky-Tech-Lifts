import { getSession } from "@/modules/identity/session";
import { getCustomerYear } from "@/modules/customers";
import { getFinanceYear, getQuoteYear } from "@/modules/finance";
import { getMaintenanceYear } from "@/modules/maintenance";
import { getProjectYear } from "@/modules/projects";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { adminPdf } from "../../../../_pdf/respond";
import { annualReportPdf } from "../../../../_pdf/reports";

export const dynamic = "force-dynamic";

// A part the reader may not see is left out; the rest of the report is made.
const allowed = <T,>(read: Promise<T>) => read.catch((error) => (error instanceof ForbiddenError ? null : Promise.reject(error)));

// The annual report: income, elevators sold by type, elevators with faults,
// and the customers of the year, each part as the reader's rights allow.
export async function GET(request: Request, { params }: RouteContext<"/admin/reports/annual/[year]">) {
  const { year: raw } = await params;
  const year = Number(raw);
  return adminPdf(await getSession(), async ({ ctx, locale, t, company }) => {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new NotFoundError();
    const [finance, quotes, projects, maintenance] = await Promise.all([
      allowed(getFinanceYear(ctx, year)),
      allowed(getQuoteYear(ctx, year)),
      allowed(getProjectYear(ctx, year)),
      allowed(getMaintenanceYear(ctx, year)),
    ]);
    if (!finance && !projects && !maintenance) throw new ForbiddenError();
    const customers = await allowed(getCustomerYear(ctx, year, finance?.byCustomer.map((row) => row.customerId) ?? []));
    return { bytes: await annualReportPdf({ year, finance, quotes, projects, maintenance, customers }, company, locale, t), filename: `annual-report-${year}.pdf` };
  }, request);
}
