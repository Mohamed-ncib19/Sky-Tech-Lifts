import { canAccessArea } from "@/domain/areas";
import { getTranslator } from "@/i18n/server";
import type { getSession } from "@/modules/identity/session";
import { getCompanyProfile } from "@/server/company";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import type { AccessContext } from "@/server/policy/can";
import { pdfResponse } from "@/server/pdf";

// A PDF download in the administration. The module functions check the
// rights; whoever lacks them, or asks for something that does not exist, is
// answered "not found", as the CSV exports are. Each route reads the session
// itself (so every entry point visibly checks it) and hands it over.
export async function adminPdf(
  session: Awaited<ReturnType<typeof getSession>>,
  build: (input: { ctx: AccessContext } & Awaited<ReturnType<typeof getTranslator>> & { company: Awaited<ReturnType<typeof getCompanyProfile>> }) => Promise<{ bytes: Uint8Array; filename: string }>,
  request: Request,
) {
  if (!session || session.user.mustChangePassword || !canAccessArea(session.ctx, "admin")) return new Response("Not found", { status: 404 });
  try {
    const [translator, company] = await Promise.all([getTranslator(), getCompanyProfile()]);
    const { bytes, filename } = await build({ ctx: session.ctx, ...translator, company });
    return pdfResponse(bytes, filename, new URL(request.url).searchParams.has("download"));
  } catch (error) {
    if (error instanceof ForbiddenError || error instanceof NotFoundError) return new Response("Not found", { status: 404 });
    throw error;
  }
}
