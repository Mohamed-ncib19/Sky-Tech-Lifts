import type { ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import type { Area } from "@/domain/areas";
import { can, type AccessContext } from "@/server/policy/can";
import type { ResolvedSession } from "@/modules/identity";
import { countUnreadNotifications } from "@/modules/notifications";
import { AppFrame } from "./app-frame";
import { APP_NAME } from "./app-name";
import type { IconKey } from "./icons";
import { BreadcrumbItem, Breadcrumbs, HStack, Heading, VStack } from "./ds";

const AREA_LABEL: Record<Area, string> = { admin: "Administration", field: "Field work", portal: "Client portal" };

type NavItem = { href: string; label: string; icon: IconKey; exact?: boolean; visible: (ctx: AccessContext) => boolean };

const always = () => true;
const managesAccounts = (ctx: AccessContext) => can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");
const seesProjects = (ctx: AccessContext) => can(ctx, "project.view_all") || can(ctx, "project.assign_own");
const managesCustomers = (ctx: AccessContext) => can(ctx, "customer.manage");
const configures = (ctx: AccessContext) => can(ctx, "completion.configure_categories") || can(ctx, "system.settings.manage");
const followsMaintenance = (ctx: AccessContext) => can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all");
const followsTasks = (ctx: AccessContext) =>
  can(ctx, "task.manage") || can(ctx, "task.review") || can(ctx, "task.manage_own_projects") || can(ctx, "task.review_own_projects");

// Sidebar order follows the specification (§6). A module is listed only once it
// exists and only for people allowed to use it: there are no dead links.
const NAVIGATION: Record<Area, NavItem[]> = {
  admin: [
    { href: "/admin", label: "Dashboard", icon: "dashboard", exact: true, visible: always },
    { href: "/admin/projects", label: "Projects", icon: "projects", visible: seesProjects },
    { href: "/admin/elevators", label: "Elevators", icon: "elevators", visible: (ctx) => seesProjects(ctx) || followsMaintenance(ctx) },
    { href: "/admin/tasks", label: "Tasks", icon: "tasks", visible: followsTasks },
    { href: "/admin/maintenance", label: "Maintenance", icon: "maintenance", visible: followsMaintenance },
    { href: "/admin/contracts", label: "Contracts", icon: "contracts", visible: followsMaintenance },
    { href: "/admin/customers", label: "Clients & Buildings", icon: "customers", visible: managesCustomers },
    { href: "/admin/employees", label: "Employees", icon: "employees", visible: managesAccounts },
    { href: "/admin/settings", label: "Settings", icon: "settings", visible: configures },
  ],
  // The field area is used on a phone: three destinations, shown as a bar at
  // the bottom of the screen.
  field: [
    { href: "/field", label: "Today", icon: "today", exact: true, visible: always },
    { href: "/field/projects", label: "Projects", icon: "projects", visible: always },
    { href: "/field/notifications", label: "Alerts", icon: "notifications", visible: always },
  ],
  // The portal is used on a phone too: three destinations in a bottom bar
  // (a fourth does not fit a narrow screen). Notifications open from the bell.
  portal: [
    { href: "/portal", label: "Overview", icon: "dashboard", exact: true, visible: always },
    { href: "/portal/buildings", label: "Buildings", icon: "buildings", visible: always },
    { href: "/portal/requests", label: "Requests", icon: "maintenance", visible: always },
  ],
};

// Decides on the server what the signed-in person may see in the navigation,
// then hands plain data to the frame.
export async function Shell({ area, session, children }: { area: Area; session: ResolvedSession; children: ReactNode }) {
  const unread = await countUnreadNotifications(session.ctx);
  const nav = NAVIGATION[area]
    .filter((item) => item.visible(session.ctx))
    .map(({ href, label, icon, exact }) => ({ href, label, icon, exact, count: href.endsWith("/notifications") ? unread : undefined }));

  return (
    <AppFrame
      appName={APP_NAME}
      areaLabel={AREA_LABEL[area]}
      homeHref={`/${area}`}
      nav={nav}
      bottomBar={area !== "admin"}
      userName={session.user.fullName}
      userEmail={session.user.email}
      unread={unread}
      notificationsHref={`/${area}/notifications`}
      signOut={logoutAction}>
      {children}
    </AppFrame>
  );
}

export type Crumb = { label: string; href: string };

// Top of every page: where you are, the page title, and the page's main actions.
// Wraps the page content so every screen has the same rhythm.
export function Page({
  title,
  crumbs,
  actions,
  children,
}: {
  title: string;
  crumbs?: Crumb[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack gap={6}>
      <VStack gap={2}>
        {crumbs?.length ? (
          <Breadcrumbs variant="supporting">
            {crumbs.map((crumb) => (
              <BreadcrumbItem key={crumb.href} href={crumb.href}>
                {crumb.label}
              </BreadcrumbItem>
            ))}
            <BreadcrumbItem isCurrent>{title}</BreadcrumbItem>
          </Breadcrumbs>
        ) : null}
        <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
          <Heading level={1}>{title}</Heading>
          {actions ? (
            <HStack gap={2} vAlign="center" wrap="wrap">
              {actions}
            </HStack>
          ) : null}
        </HStack>
      </VStack>
      {children}
    </VStack>
  );
}
