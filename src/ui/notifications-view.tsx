import { redirect } from "next/navigation";
import type { Area } from "@/domain/areas";
import { requireArea } from "@/server/auth/session";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/server/services/notifications";
import { DataTable } from "./data-table";
import { Button, Card, Text, VStack } from "./ds";
import { EmptyState } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";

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
    <Page
      title="Notifications"
      actions={
        unread > 0 ? (
          <form action={markAll}>
            <Button type="submit" label="Mark all as read" />
          </form>
        ) : null
      }>
      {notifications.length === 0 ? (
        <EmptyState
          title="Nothing yet"
          description="Assignments, approvals and requests that concern you will appear here."
        />
      ) : (
        <Card>
          <DataTable
            label="Notifications"
            columns={[
              { key: "what", header: "Notification" },
              { key: "when", header: "Received" },
              { key: "state", header: "State" },
              { key: "open", header: "Open", align: "end" },
            ]}
            rows={notifications.map((n) => ({
              id: n.id,
              cells: {
                what: (
                  <VStack gap={0}>
                    <Text weight={n.readAt ? "normal" : "semibold"}>{n.title}</Text>
                    {n.body ? (
                      <Text type="supporting" color="secondary">
                        {n.body}
                      </Text>
                    ) : null}
                  </VStack>
                ),
                when: dateFormat.format(n.createdAt),
                state: n.readAt ? "Read" : <StatusBadge status="unread" />,
                open: (
                  <form action={open.bind(null, n.id)}>
                    <Button type="submit" size="sm" label={`Open: ${n.title}`}>
                      Open
                    </Button>
                  </form>
                ),
              },
            }))}
          />
        </Card>
      )}
    </Page>
  );
}
