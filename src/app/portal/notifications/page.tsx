import type { Metadata } from "next";
import { NotificationsView } from "@/ui/notifications-view";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <NotificationsView area="portal" />;
}
