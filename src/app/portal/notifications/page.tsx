import { NotificationsView } from "@/ui/notifications-view";
import { pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("pages.notifications.title");

export default function NotificationsPage() {
  return <NotificationsView area="portal" />;
}
