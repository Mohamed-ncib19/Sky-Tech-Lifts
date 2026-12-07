import { canAccessArea } from "@/domain/areas";
import { getSession } from "@/modules/identity/session";
import { ForbiddenError } from "@/server/errors";
import { EXPORTS, toCsv } from "../../exports";

export const dynamic = "force-dynamic";

// One export as a CSV file. The list function checks the right; a person
// without it is answered "not found".
export async function GET(_request: Request, { params }: RouteContext<"/admin/reports/export/[name]">) {
  const session = await getSession();
  if (!session || session.user.mustChangePassword || !canAccessArea(session.ctx, "admin")) return new Response("Not found", { status: 404 });
  const { name } = await params;
  const report = Object.hasOwn(EXPORTS, name) ? EXPORTS[name] : null;
  if (!report) return new Response("Not found", { status: 404 });
  let rows;
  try {
    rows = await report.rows(session.ctx);
  } catch (error) {
    if (error instanceof ForbiddenError) return new Response("Not found", { status: 404 });
    throw error;
  }
  // The byte order mark makes spreadsheet programs read accents correctly.
  return new Response(`\uFEFF${toCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
