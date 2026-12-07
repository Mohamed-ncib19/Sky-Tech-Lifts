"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { Icon } from "@astryxdesign/core/Icon";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { HStack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { NavyRail } from "@/app/providers";
import type { Area } from "@/domain/areas";
import { usePreferences } from "@/i18n/client";
import { CommandSearch } from "./command-palette";
import { WorkflowGuideButton } from "./help-drawer";
import { ICONS, type IconKey } from "./icons";
import { LiveUpdates } from "./live";
import { NotificationCenter, type NotificationSummary } from "./notification-center";
import { PreferenceControls, ThemeSwitch } from "./preference-controls";

export type FrameNavItem = { href: string; label: string; icon: IconKey; exact?: boolean; group?: string; count?: number; urgent?: boolean };

// Below this width the screen is a phone held in one hand.
export const PHONE = "(max-width: 767px)";
const SIDEBAR_STORAGE_KEY = "elev_sidebar_collapsed";

// The frame around every signed-in page.
//   wide screens  navy rail (collapsible/resizable, persisted) | top bar (context, search, quick-create, prefs, bell dropdown+modal) | page
//   phones        office area: the rail becomes a drawer opened from the top bar
//                 field/portal: the rail becomes a bar at the bottom, under the thumb
export function AppFrame({
  area,
  appName,
  areaLabel,
  homeHref,
  nav,
  bottomBar,
  userName,
  userEmail,
  unread,
  initialNotifications,
  notificationsHref,
  search,
  create = [],
  signOut,
  children,
}: {
  area: Area;
  appName: string;
  areaLabel: string;
  homeHref: string;
  nav: FrameNavItem[];
  bottomBar: boolean;
  userName: string;
  userEmail: string;
  unread: number;
  initialNotifications: NotificationSummary[];
  notificationsHref: string;
  search?: (query: string) => Promise<{ id: string; label: string; detail: string; group: string }[]>;
  create?: { href: string; label: string }[];
  signOut: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = usePreferences();
  const isPhone = useMediaQuery(PHONE, false);
  const hasBottomBar = bottomBar && isPhone;

  // Remember sidebar collapsed state per browser and support Ctrl+B / Cmd+B shortcut.
  const storedCollapsed = useSyncExternalStore(
    (onStoreChange) => {
      const onStorage = () => onStoreChange();
      window.addEventListener("storage", onStorage);
      window.addEventListener("elev:sidebar-toggle", onStorage);
      return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("elev:sidebar-toggle", onStorage);
      };
    },
    () => {
      try {
        return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const [collapsedOverride, setCollapsedOverride] = useState<boolean | null>(null);
  const collapsed = collapsedOverride ?? storedCollapsed;

  const handleCollapsedChange = (next: boolean) => {
    setCollapsedOverride(next);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      window.dispatchEvent(new Event("elev:sidebar-toggle"));
    } catch {
      // Ignore storage failures
    }
  };
  useEffect(() => {
    if (hasBottomBar) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setCollapsedOverride((prev) => {
          const currentVal = prev ?? (localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1");
          const next = !currentVal;
          try {
            localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
          } catch {
            // Ignore
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasBottomBar]);

  const isCurrent = (item: FrameNavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const current = nav.find(isCurrent);
  const isNested = Boolean(current && pathname !== current.href && !current.exact);

  const accountItems = [
    { id: "who", label: userEmail, isDisabled: true },
    { id: "password", label: t("topbar.changePassword"), onClick: () => router.push("/change-password") },
    { id: "sign-out", label: t("topbar.signOut"), onClick: () => void signOut() },
  ];
  const accountMenu = (
    <DropdownMenu
      button={{ label: userName, variant: "ghost", icon: <Avatar name={userName} size="sm" tooltip={false} />, isIconOnly: isPhone }}
      alignment="end"
      items={accountItems}
    />
  );

  const groups: { key: string; title: string }[] = [
    { key: "work", title: t("nav.group.work") },
    { key: "service", title: t("nav.group.service") },
    { key: "business", title: t("nav.group.business") },
    { key: "admin", title: t("nav.group.admin") },
  ];
  const showTitles = nav.length >= 6 && nav.some((item) => item.group);
  const sections = showTitles
    ? groups.map((group) => ({ ...group, items: nav.filter((item) => item.group === group.key) })).filter((group) => group.items.length > 0)
    : [{ key: "all", title: areaLabel, items: nav }];
  const count = (item: FrameNavItem) => (item.count ? <Badge label={item.count} variant={item.urgent ? "orange" : "info"} /> : undefined);
  const navItem = (item: FrameNavItem) => (
    <SideNavItem key={item.href} label={item.label} href={item.href} icon={ICONS[item.icon]} isSelected={isCurrent(item)} endContent={count(item)} />
  );

  return (
    <AppShell
      contentPadding={0}
      mobileNav={hasBottomBar ? false : { breakpoint: "md" }}
      topNav={
        <TopNav
          label={t("topbar.account")}
          heading={
            hasBottomBar ? (
              <TopNavHeading logo={<Icon icon={ICONS.elevators} color="accent" />} heading={appName} headingHref={homeHref} />
            ) : (
              <TopNavHeading
                logo={<Icon icon={ICONS[current?.icon ?? "dashboard"]} color="accent" />}
                heading={current?.label ?? areaLabel}
                headingHref={current?.href ?? homeHref}
                subheading={isNested ? areaLabel : undefined}
              />
            )
          }
          startContent={undefined}
          centerContent={
            search && !isPhone ? (
              <CommandSearch search={search} pages={nav.map((item) => ({ href: item.href, label: item.label }))} create={create} isCompact={false} />
            ) : undefined
          }
          endContent={
            <div style={{ marginRight: 24 }}>
              <HStack gap={10} hAlign="end" vAlign="center">
              {search && isPhone ? (
                <CommandSearch search={search} pages={nav.map((item) => ({ href: item.href, label: item.label }))} create={create} isCompact />
              ) : null}
              <PreferenceControls compact />
              <NotificationCenter
                initialUnread={unread}
                initialItems={initialNotifications}
                notificationsHref={notificationsHref}
              />
              {hasBottomBar ? accountMenu : null}
            </HStack>
            </div>
          }
        />
      }
      sideNav={
        hasBottomBar ? undefined : (
          <NavyRail>
            <SideNav
              header={
                <SideNavHeading
                  icon={<Icon icon={ICONS.elevators} color="accent" />}
                  heading={appName}
                  subheading={areaLabel}
                  headingHref={homeHref}
                />
              }
              collapsible={{
                isCollapsed: collapsed,
                onCollapsedChange: handleCollapsedChange,
                hasButton: true,
                buttonLabel: collapsed ? t("topbar.expand") : t("topbar.collapse"),
              }}
              resizable={{
                defaultWidth: 260,
                minWidth: 210,
                maxWidth: 340,
                autoSaveId: "elev-sidenav-width",
              }}
              topContent={
                create.length > 0 ? (
                  <DropdownMenu
                    button={{ label: t("action.new"), variant: "primary", icon: <Icon icon={ICONS.add} /> }}
                    items={create.map((item) => ({ id: item.href, label: item.label, onClick: () => router.push(item.href) }))}
                  />
                ) : undefined
              }
              footer={
                <DropdownMenu
                  button={{ label: userName, variant: "ghost", icon: <Avatar name={userName} size="sm" tooltip={false} /> }}
                  items={accountItems}
                />
              }>
              {sections.map((section) => (
                <SideNavSection key={section.key} title={section.title} isHeaderHidden={!showTitles}>
                  {section.items.map(navItem)}
                </SideNavSection>
              ))}
            </SideNav>
          </NavyRail>
        )
      }>
      <Layout
        padding={isPhone ? 4 : 6}
        contentWidth={1440}
        content={<LayoutContent label="Page">{children}</LayoutContent>}
        footer={
          hasBottomBar ? (
            <LayoutFooter label={areaLabel} role="navigation" hasDivider padding={0}>
              <TabList value={current?.href ?? ""} onChange={(href) => router.push(href)} layout="fill" size="lg" role="list">
                {nav.map((item) => (
                  <Tab
                    key={item.href}
                    value={item.href}
                    label={item.label}
                    href={item.href}
                    icon={<Icon icon={ICONS[item.icon]} />}
                    endContent={count(item)}
                  />
                ))}
              </TabList>
            </LayoutFooter>
          ) : undefined
        }
      />
    </AppShell>
  );
}
