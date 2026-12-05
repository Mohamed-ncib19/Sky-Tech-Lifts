import { getSession } from "@/modules/identity/session";
import { subscribeLive } from "@/server/live";

// The live connection of an open screen (docs/DECISIONS.md D-017): a
// server-sent event stream that says when something changed, so the screen
// re-reads its data, and when the signed-in person received a notification.
// Nothing confidential travels here: a change is announced without its content,
// and a notification title reaches only its recipient.

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;
// The stream ends after a while; the browser reconnects by itself and the
// session is checked again, so a deactivated account stops receiving.
const MAX_AGE_MS = 10 * 60_000;

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const userId = session.user.id;

  const encoder = new TextEncoder();
  let close = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const write = (text: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      const unsubscribe = await subscribeLive((event) => {
        if (event.type === "changed") send("changed", { entity: event.entity });
        else if (event.userIds.includes(userId)) send("notified", { title: event.title, linkPath: event.linkPath });
      });
      const heartbeat = setInterval(() => write(": keep-alive\n\n"), HEARTBEAT_MS);
      const expiry = setTimeout(() => close(), MAX_AGE_MS);
      close = () => {
        if (!open) return;
        open = false;
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(expiry);
        try {
          controller.close();
        } catch {
          // Already closed by the browser.
        }
      };
      request.signal.addEventListener("abort", () => close());
      if (request.signal.aborted) close();
      // Tells the browser how long to wait before reconnecting, then that the stream is ready.
      write("retry: 2000\n\n");
      send("ready", {});
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Reverse proxies must pass each event on at once instead of buffering.
      "X-Accel-Buffering": "no",
    },
  });
}
