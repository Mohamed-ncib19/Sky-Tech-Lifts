"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { HStack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { NavyRail } from "@/app/providers";
import { ICONS, type IconKey } from "./icons";
import { LiveUpdates } from "./live";

export type FrameNavItem = { href: string; label: string; icon: IconKey; exact?: boolean; count?: number };

// Below this width the screen is a phone held in one hand.
export const PHONE = "(max-width: 767px)";

// The frame around every signed-in page.
//   wide screens  navy rail | top bar (live state, notifications, account) | page
//   phones        office area: the rail becomes a drawer opened from the top bar
//                 field area:  the rail becomes a bar at the bottom, under the thumb
export function AppFrame({
  appName,
  areaLabel,
  homeHref,
  nav,
  bottomBar,
  userName,
  userEmail,
  unread,
  notificationsHref,
  signOut,
  children,
}: {
  appName: string;
  areaLabel: string;
  homeHref: string;
  nav: FrameNavItem[];
  // Field area: on a phone the navigation sits at the bottom of the screen.
  bottomBar: boolean;
  userName: string;
  userEmail: string;
  unread: number;
  notificationsHref: string;
  signOut: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isPhone = useMediaQuery(PHONE, false);
  const hasBottomBar = bottomBar && isPhone;
  const isCurrent = (item: FrameNavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const current = nav.find(isCurrent);
  const count = (item: FrameNavItem) => (item.count ? <Badge label={item.count} variant="info" /> : undefined);

  return (
    <AppShell
      contentPadding={0}
      mobileNav={hasBottomBar ? false : { breakpoint: "md" }}
      topNav={
        <TopNav
          label="Account"
          heading={hasBottomBar ? <TopNavHeading heading={appName} headingHref={homeHref} /> : undefined}
          endContent={
            <HStack gap={2} vAlign="center">
              <LiveUpdates />
              <IconButton
                label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                tooltip="Notifications"
                variant="ghost"
                href={notificationsHref}
                icon={
                  <HStack gap={1} vAlign="center">
                    <Icon icon={ICONS.notifications} />
                    {unread > 0 ? <Badge label={unread} variant="info" /> : null}
                  </HStack>
                }
                width="auto"
              />
              <DropdownMenu
                button={{
                  label: userName,
                  variant: "ghost",
                  icon: <Avatar name={userName} size="sm" tooltip={false} />,
                  isIconOnly: isPhone,
                }}
                alignment="end"
                items={[
                  { id: "who", label: userEmail, isDisabled: true },
                  { id: "password", label: "Change password", onClick: () => router.push("/change-password") },
                  { id: "sign-out", label: "Sign out", onClick: () => void signOut() },
                ]}
              />
            </HStack>
          }
        />
      }
      sideNav={
        hasBottomBar ? undefined : (
          <NavyRail>
            <SideNav header={<SideNavHeading heading={appName} subheading={areaLabel} headingHref={homeHref} />}>
              <SideNavSection title={areaLabel} isHeaderHidden>
                {nav.map((item) => (
                  <SideNavItem
                    key={item.href}
                    label={item.label}
                    href={item.href}
                    icon={ICONS[item.icon]}
                    isSelected={isCurrent(item)}
                    endContent={count(item)}
                  />
                ))}
              </SideNavSection>
            </SideNav>
          </NavyRail>
        )
      }>
      <Layout
        padding={isPhone ? 4 : 6}
        contentWidth={1280}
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
