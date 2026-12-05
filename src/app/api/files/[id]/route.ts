import { NotFoundError } from "@/server/errors";
import { getSession } from "@/modules/identity/session";
import { openFile } from "@/modules/files";
// Loaded for its file access rule: a photo attached to a task opens for whoever
// may see that task. Every module that attaches files is imported here.
import "@/modules/tasks";
import "@/modules/completions";
import "@/modules/maintenance";

// The only way file content leaves the server. Access is checked against the
// record the file is attached to; a file the caller may not see answers 404.
export async function GET(_request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) return new Response("Not found", { status: 404 });

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  try {
    const file = await openFile(session.ctx, id);
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.sizeBytes),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError) return new Response("Not found", { status: 404 });
    throw error;
  }
}
