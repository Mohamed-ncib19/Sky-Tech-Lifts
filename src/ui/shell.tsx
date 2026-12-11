import type { ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import { paletteSearch } from "@/app/admin/search/palette-action";
import type { Area } from "@/domain/areas";
import { translate, type TranslationKey } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { getAttention } from "@/modules/dashboard";
import type { ResolvedSession } from "@/modules/identity";
import { countUnreadNotifications, listNotifications } from "@/modules/notifications";
import { can, type AccessContext } from "@/server/policy/can";
import { AppFrame } from "./app-frame";
import { BreadcrumbItem, Breadcrumbs, HStack, Heading, Text, VStack } from "./ds";
import type { IconKey } from "./icons";
import type { NotificationSummary } from "./notification-center";

type NavGroup = "work" | "service" | "business" | "admin";
type NavItem = { href: string; labelKey: TranslationKey; icon: IconKey; exact?: boolean; group?: NavGroup; visible: (ctx: AccessContext) => boolean };

const always = () => true;
const managesAccounts = (ctx: AccessContext) => can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");
const seesProjects = (ctx: AccessContext) => can(ctx, "project.view_all") || can(ctx, "project.assign_own");
const managesCustomers = (ctx: AccessContext) => can(ctx, "customer.manage");
const configures = (ctx: AccessContext) => can(ctx, "completion.configure_categories") || can(ctx, "system.settings.manage") || can(ctx, "role.manage");
const seesReports = (ctx: AccessContext) => can(ctx, "project.view_all") || can(ctx, "finance.view") || can(ctx, "inventory.manage");
const followsMaintenance = (ctx: AccessContext) => can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all");
const followsTasks = (ctx: AccessContext) =>
  can(ctx, "task.manage") || can(ctx, "task.review") || can(ctx, "task.manage_own_projects") || can(ctx, "task.review_own_projects");

const NAVIGATION: Record<Area, NavItem[]> = {
  admin: [
    { href: "/admin", labelKey: "nav.today", icon: "dashboard", exact: true, group: "work", visible: always },
    { href: "/admin/projects", labelKey: "nav.projects", icon: "projects", group: "work", visible: seesProjects },
    { href: "/admin/tasks", labelKey: "nav.tasks", icon: "tasks", group: "work", visible: followsTasks },
    { href: "/admin/elevators", labelKey: "nav.elevators", icon: "elevators", group: "work", visible: (ctx) => seesProjects(ctx) || followsMaintenance(ctx) },
    { href: "/admin/maintenance", labelKey: "nav.maintenance", icon: "maintenance", group: "service", visible: followsMaintenance },
    { href: "/admin/contracts", labelKey: "nav.contracts", icon: "contracts", group: "service", visible: followsMaintenance },
    { href: "/admin/calendar", labelKey: "nav.calendar", icon: "calendar", group: "service", visible: followsMaintenance },
    { href: "/admin/customers", labelKey: "nav.customers", icon: "customers", group: "business", visible: managesCustomers },
    { href: "/admin/inventory", labelKey: "nav.inventory", icon: "inventory", group: "business", visible: (ctx) => can(ctx, "inventory.manage") },
    { href: "/admin/finance", labelKey: "nav.finance", icon: "finance", group: "business", visible: (ctx) => can(ctx, "finance.view") },
    { href: "/admin/reports", labelKey: "nav.reports", icon: "reports", group: "business", visible: seesReports },
    { href: "/admin/employees", labelKey: "nav.employees", icon: "employees", group: "admin", visible: managesAccounts },
    { href: "/admin/audit", labelKey: "nav.audit", icon: "audit", group: "admin", visible: (ctx) => can(ctx, "audit.view") },
    { href: "/admin/settings", labelKey: "nav.settings", icon: "settings", group: "admin", visible: configures },
  ],
  field: [
    { href: "/field", labelKey: "nav.today", icon: "today", exact: true, visible: always },
    { href: "/field/projects", labelKey: "nav.projects", icon: "projects", visible: always },
    { href: "/field/maintenance", labelKey: "nav.chiefWork", icon: "maintenance", visible: (ctx) => can(ctx, "maintenance.lead") },
    { href: "/field/notifications", labelKey: "nav.alerts", icon: "notifications", visible: always },
  ],
  portal: [
    { href: "/portal", labelKey: "nav.overview", icon: "dashboard", exact: true, visible: always },
    { href: "/portal/buildings", labelKey: "nav.buildings", icon: "buildings", visible: always },
    { href: "/portal/requests", labelKey: "nav.requests", icon: "maintenance", visible: always },
  ],
};

const CREATE: { href: string; labelKey: TranslationKey; visible: (ctx: AccessContext) => boolean }[] = [
  { href: "/admin/projects/new", labelKey: "create.project", visible: (ctx) => can(ctx, "project.create") },
  { href: "/admin/customers/new", labelKey: "create.customer", visible: managesCustomers },
  { href: "/admin/contracts/new", labelKey: "create.contract", visible: (ctx) => can(ctx, "maintenance.contract.manage") },
  { href: "/admin/finance/invoices/new", labelKey: "create.invoice", visible: (ctx) => can(ctx, "finance.manage") },
  { href: "/admin/employees/new", labelKey: "create.employee", visible: managesAccounts },
];

// Decides on the server what the signed-in person may see in the navigation,
// including unread notifications and per-module attention counts, then hands plain data to the frame.
export async function Shell({ area, session, children }: { area: Area; session: ResolvedSession; children: ReactNode }) {
  const locale = await getLocale();
  const [unread, recentNotifications, attention] = await Promise.all([
    countUnreadNotifications(session.ctx),
    listNotifications(session.ctx, { limit: 25 }),
    area === "admin" ? getAttention(session.ctx, locale) : Promise.resolve([]),
  ]);
  const t = (key: TranslationKey) => translate(locale, key);

  const projectAlerts = attention.filter((a) =>
    ["completion_review", "project_without_chief", "project_late"].includes(a.kind),
  ).length;
  const taskAlerts = attention.filter((a) => ["task_review", "task_blocked", "task_unassigned"].includes(a.kind)).length;
  const maintAlerts = attention.filter((a) => a.kind.startsWith("maintenance_")).length;

  const nav = NAVIGATION[area]
    .filter((item) => item.visible(session.ctx))
    .map(({ href, labelKey, icon, exact, group }) => {
      let count: number | undefined;
      let urgent = false;
      if (href === "/admin/projects" && projectAlerts > 0) {
        count = projectAlerts;
        urgent = true;
      } else if (href === "/admin/tasks" && taskAlerts > 0) {
        count = taskAlerts;
        urgent = true;
      } else if (href === "/admin/maintenance" && maintAlerts > 0) {
        count = maintAlerts;
        urgent = true;
      } else if (href.endsWith("/notifications") && unread > 0) {
        count = unread;
      }
      return { href, label: t(labelKey), icon, exact, group, count, urgent };
    });

  const create = area === "admin" ? CREATE.filter((item) => item.visible(session.ctx)).map(({ href, labelKey }) => ({ href, label: t(labelKey) })) : [];

  const initialNotifications: NotificationSummary[] = recentNotifications.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    linkPath: item.linkPath,
    readAt: item.readAt ? item.readAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
  }));

  return (
    <AppFrame
      area={area}
      appName={t("app.name")}
      areaLabel={t(`area.${area}`)}
      homeHref={`/${area}`}
      nav={nav}
      bottomBar={area !== "admin"}
      userName={session.user.fullName}
      userEmail={session.user.email}
      unread={unread}
      initialNotifications={initialNotifications}
      notificationsHref={`/${area}/notifications`}
      search={area === "admin" ? paletteSearch : undefined}
      create={create}
      signOut={logoutAction}>
      {children}
    </AppFrame>
  );
}

export type Crumb = { label: string; href: string };

// Top of every page (docs/REDESIGN_STRATEGY.md §5.1): where you are, the
// record's reference and title, one line of context (`meta`: its state, owner,
// deadline), and the page's actions: one primary at most, the rest secondary.
export function Page({
  title,
  subtitle,
  reference,
  crumbs,
  actions,
  meta,
  children,
}: {
  title: string;
  subtitle?: string;
  reference?: string;
  crumbs?: Crumb[];
  actions?: ReactNode;
  // The record's state and context, under the title: status tokens and short facts.
  meta?: ReactNode;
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
          <VStack gap={1}>
            {reference ? (
              <Text color="secondary" weight="semibold" className="font-condensed tabular-nums">
                {reference}
              </Text>
            ) : null}
            <Heading level={1}>{title}</Heading>
            {subtitle ? <Text color="secondary">{subtitle}</Text> : null}
            {meta ? (
              <HStack gap={3} vAlign="center" wrap="wrap" paddingBlockStart={1}>
                {meta}
              </HStack>
            ) : null}
          </VStack>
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
