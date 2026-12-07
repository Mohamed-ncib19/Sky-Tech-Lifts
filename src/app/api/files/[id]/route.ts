import { getSession } from "@/modules/identity/session";
import { serveFile } from "@/modules/files";
// Loaded for its file access rule: a photo attached to a task opens for whoever
// may see that task. Every module that attaches files is imported here.
import "@/modules/tasks";
import "@/modules/completions";
import "@/modules/maintenance";
import "@/modules/documents";

// The only way file content leaves the server. Access is checked against the
// record the file is attached to, on every request; a file the caller may not
// see answers 404. A browser that already has the file is answered "unchanged"
// instead of being sent the content again (serveFile).
export async function GET(request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) return new Response("Not found", { status: 404 });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  // "?size=small" asks for the small copy of a photo (galleries).
  const small = new URL(request.url).searchParams.get("size") === "small";
  return serveFile(session.ctx, id, request.headers.get("if-none-match"), small);
}
