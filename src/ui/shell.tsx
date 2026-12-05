import type { ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import type { Area } from "@/domain/areas";
import { can, type AccessContext } from "@/server/policy/can";
import type { ResolvedSession } from "@/modules/identity";
import { countUnreadNotifications } from "@/modules/notifications";
import { AppFrame } from "./app-frame";
import { APP_NAME } from "./app-name";
import { BreadcrumbItem, Breadcrumbs, HStack, Heading, VStack } from "./ds";

const AREA_LABEL: Record<Area, string> = { admin: "Administration", field: "Field work", portal: "Client portal" };

type NavItem = { href: string; label: string; exact?: boolean; visible: (ctx: AccessContext) => boolean };

const always = () => true;
const managesAccounts = (ctx: AccessContext) => can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");
const seesProjects = (ctx: AccessContext) => can(ctx, "project.view_all") || can(ctx, "project.assign_own");
const managesCustomers = (ctx: AccessContext) => can(ctx, "customer.manage");
const configures = (ctx: AccessContext) => can(ctx, "completion.configure_categories");
const followsTasks = (ctx: AccessContext) =>
  can(ctx, "task.manage") || can(ctx, "task.review") || can(ctx, "task.manage_own_projects") || can(ctx, "task.review_own_projects");

// Sidebar order follows the specification (§6). A module is listed only once it
// exists and only for people allowed to use it: there are no dead links.
const NAVIGATION: Record<Area, NavItem[]> = {
  admin: [
    { href: "/admin", label: "Dashboard", exact: true, visible: always },
    { href: "/admin/projects", label: "Projects", visible: seesProjects },
    { href: "/admin/tasks", label: "Tasks", visible: followsTasks },
    { href: "/admin/customers", label: "Clients & Buildings", visible: managesCustomers },
    { href: "/admin/employees", label: "Employees", visible: managesAccounts },
    { href: "/admin/settings/completion-evidence", label: "Settings", visible: configures },
  ],
  field: [{ href: "/field", label: "Today", exact: true, visible: always }],
  portal: [{ href: "/portal", label: "Overview", exact: true, visible: always }],
};

// Decides on the server what the signed-in person may see in the navigation,
// then hands plain data to the frame.
export async function Shell({ area, session, children }: { area: Area; session: ResolvedSession; children: ReactNode }) {
  const unread = await countUnreadNotifications(session.ctx);
  const nav = NAVIGATION[area]
    .filter((item) => item.visible(session.ctx))
    .map(({ href, label, exact }) => ({ href, label, exact }));

  return (
    <AppFrame
      appName={APP_NAME}
      areaLabel={AREA_LABEL[area]}
      homeHref={`/${area}`}
      nav={nav}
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
