import { NextResponse } from "next/server";
import { getSession } from "@/modules/identity/session";
import { countUnreadNotifications, listNotifications, markAllNotificationsRead, markNotificationRead } from "@/modules/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [items, unread] = await Promise.all([
    listNotifications(session.ctx, { limit: 50 }),
    countUnreadNotifications(session.ctx),
  ]);
  return NextResponse.json({
    unread,
    items: items.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      body: item.body,
      linkPath: item.linkPath,
      readAt: item.readAt ? item.readAt.toISOString() : null,
      createdAt: item.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const payload = (await request.json().catch(() => null)) as { action?: string; id?: string } | null;
  if (!payload) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (payload.action === "markAll") {
    await markAllNotificationsRead(session.ctx);
    return NextResponse.json({ ok: true });
  }

  if (payload.action === "markRead" && typeof payload.id === "string" && payload.id.length > 0) {
    const result = await markNotificationRead(session.ctx, payload.id);
    return NextResponse.json({ ok: true, linkPath: result.linkPath });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
