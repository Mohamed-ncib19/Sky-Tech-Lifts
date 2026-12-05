import { redirect } from "next/navigation";
import type { Area } from "@/domain/areas";
import { requireArea } from "@/server/auth/session";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/server/services/notifications";
import { PageHeader } from "./shell";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

// The notification list of the signed-in user, shared by the three areas.
export async function NotificationsView({ area }: { area: Area }) {
  const session = await requireArea(area);
  const notifications = await listNotifications(session.ctx);
  const unread = notifications.filter((n) => !n.readAt).length;

  async function open(id: string) {
    "use server";
    const current = await requireArea(area);
    const { linkPath } = await markNotificationRead(current.ctx, id);
    redirect(linkPath);
  }

  async function markAll() {
    "use server";
    const current = await requireArea(area);
    await markAllNotificationsRead(current.ctx);
    redirect(`/${area}/notifications`);
  }

  return (
    <>
      <PageHeader title="Notifications">
        {unread > 0 ? (
          <form action={markAll}>
            <button type="submit" className="btn-quiet">
              Mark all as read
            </button>
          </form>
        ) : null}
      </PageHeader>
      {notifications.length === 0 ? (
        <p className="panel px-5 py-8 text-steel-600">
          Nothing yet. Assignments, approvals and requests that concern you will appear here.
        </p>
      ) : (
        <ul className="panel divide-y divide-steel-200">
          {notifications.map((n) => (
            <li key={n.id}>
              <form action={open.bind(null, n.id)}>
                <button type="submit" className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-steel-50">
                  <span
                    aria-hidden="true"
                    className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${n.readAt ? "bg-steel-200" : "bg-brand"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block ${n.readAt ? "" : "font-semibold"}`}>
                      {n.title}
                      {n.readAt ? null : <span className="sr-only"> (unread)</span>}
                    </span>
                    {n.body ? <span className="block text-sm text-steel-600">{n.body}</span> : null}
                    <span className="block text-sm text-steel-600">{dateFormat.format(n.createdAt)}</span>
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
