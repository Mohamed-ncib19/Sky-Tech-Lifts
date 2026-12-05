"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { HStack } from "@astryxdesign/core/Stack";
import { TopNav } from "@astryxdesign/core/TopNav";
import { NavyRail } from "@/app/providers";

export type FrameNavItem = { href: string; label: string; exact?: boolean };

// The frame around every signed-in page: navy navigation rail, a top bar with
// notifications and the account menu, and the page content. On a phone the rail
// becomes a drawer opened from the top bar.
export function AppFrame({
  appName,
  areaLabel,
  homeHref,
  nav,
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
  userName: string;
  userEmail: string;
  unread: number;
  notificationsHref: string;
  signOut: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isCurrent = (item: FrameNavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <AppShell
      contentPadding={6}
      topNav={
        <TopNav
          label="Account"
          endContent={
            <HStack gap={2} vAlign="center">
              <Button
                label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                variant="ghost"
                href={notificationsHref}
                endContent={unread > 0 ? <Badge label={unread} variant="info" /> : undefined}>
                Notifications
              </Button>
              <DropdownMenu
                button={{ label: userName, variant: "ghost" }}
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
        <NavyRail>
          <SideNav header={<SideNavHeading heading={appName} subheading={areaLabel} headingHref={homeHref} />}>
            <SideNavSection title={areaLabel} isHeaderHidden>
              {nav.map((item) => (
                <SideNavItem key={item.href} label={item.label} href={item.href} isSelected={isCurrent(item)} />
              ))}
            </SideNavSection>
          </SideNav>
        </NavyRail>
      }>
      {children}
    </AppShell>
  );
}
