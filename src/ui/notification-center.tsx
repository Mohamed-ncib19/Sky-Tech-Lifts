"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Divider } from "@astryxdesign/core/Divider";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { List, ListItem } from "@astryxdesign/core/List";
import { Popover } from "@astryxdesign/core/Popover";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import { Section } from "@astryxdesign/core/Section";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Heading, Text } from "@astryxdesign/core/Text";
import { usePreferences } from "@/i18n/client";
import { formatDateTime } from "./format";
import { ICONS } from "./icons";

export type NotificationSummary = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkPath: string;
  readAt: string | null;
  createdAt: string;
};

const PHONE = "(max-width: 767px)";
export const NOTIFICATIONS_EVENT = "elev:notifications-updated";

export function NotificationCenter({
  initialUnread,
  initialItems,
  notificationsHref,
}: {
  initialUnread: number;
  initialItems: NotificationSummary[];
  notificationsHref: string;
}) {
  const router = useRouter();
  const { locale, t } = usePreferences();
  const isPhone = useMediaQuery(PHONE, false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationSummary[]>(initialItems);
  const [seenProps, setSeenProps] = useState({ initialUnread, initialItems });
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState(false);

  if (seenProps.initialUnread !== initialUnread || seenProps.initialItems !== initialItems) {
    setSeenProps({ initialUnread, initialItems });
    setUnread(initialUnread);
    setItems(initialItems);
  }

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { unread: number; items: NotificationSummary[] };
      setUnread(data.unread);
      setItems(data.items);
    } catch {
      // Ignore transient offline errors
    }
  }, []);

  useEffect(() => {
    const onLive = () => {
      void reload();
    };
    window.addEventListener(NOTIFICATIONS_EVENT, onLive);
    return () => window.removeEventListener(NOTIFICATIONS_EVENT, onLive);
  }, [reload]);

  const markRead = async (item: NotificationSummary, navigate = true) => {
    const wasUnread = !item.readAt;
    if (wasUnread) {
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, readAt: nowIso } : entry)));
      setUnread((prev) => Math.max(0, prev - 1));
      void fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "markRead", id: item.id }),
      }).then(() => router.refresh());
    }
    if (navigate) {
      setPopoverOpen(false);
      setModalOpen(false);
      router.push(item.linkPath);
    }
  };

  const markAllRead = async () => {
    if (unread === 0 || busy) return;
    setBusy(true);
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((entry) => (entry.readAt ? entry : { ...entry, readAt: nowIso })));
    setUnread(0);
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "markAll" }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const previewItems = items.slice(0, 5);
  const filteredItems = filter === "unread" ? items.filter((item) => !item.readAt) : items;

  const popoverBody = (
    <VStack gap={0} width={isPhone ? "100%" : 380}>
      <Section padding={3}>
        <HStack hAlign="between" vAlign="center" gap={2}>
          <HStack gap={2} vAlign="center">
            <Heading level={4} accessibilityLevel={2}>
              {t("topbar.notifications")}
            </Heading>
            {unread > 0 ? <Badge label={unread} variant="info" /> : null}
          </HStack>
          {unread > 0 ? (
            <Button label={t("pages.notifications.markAll")} variant="ghost" size="sm" isDisabled={busy} onClick={() => void markAllRead()} />
          ) : null}
        </HStack>
      </Section>
      <Divider />
      {previewItems.length === 0 ? (
        <Section padding={4}>
          <EmptyState isCompact title={t("pages.notifications.emptyTitle")} description={t("pages.notifications.emptyDesc")} />
        </Section>
      ) : (
        <ScrollableArea axis="block" height={Math.min(340, previewItems.length * 78 + 8)} label={t("topbar.notifications")}>
          <List hasDividers density="balanced" edge="flush" aria-label={t("topbar.notifications")}>
            {previewItems.map((item) => (
              <ListItem
                key={item.id}
                align="start"
                startContent={
                  <StatusDot
                    variant={item.readAt ? "neutral" : "accent"}
                    label={item.readAt ? t("pages.notifications.read") : t("status.unread")}
                  />
                }
                label={
                  <Text weight={item.readAt ? "normal" : "semibold"} maxLines={1}>
                    {item.title}
                  </Text>
                }
                description={
                  <VStack gap={0.5}>
                    {item.body ? (
                      <Text type="supporting" color="secondary" maxLines={2}>
                        {item.body}
                      </Text>
                    ) : null}
                    <Text type="supporting" color="secondary">
                      {formatDateTime(new Date(item.createdAt), locale)}
                    </Text>
                  </VStack>
                }
                onClick={() => void markRead(item, true)}
              />
            ))}
          </List>
        </ScrollableArea>
      )}
      <Divider />
      <Section padding={2}>
        <HStack hAlign="between" vAlign="center" gap={2}>
          <Button
            label={t("topbar.notificationsSeeMore")}
            variant="secondary"
            size="sm"
            width="100%"
            onClick={() => {
              setPopoverOpen(false);
              setModalOpen(true);
              void reload();
            }}
          />
        </HStack>
      </Section>
    </VStack>
  );

  const modalContent = (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" gap={3} wrap="wrap">
        <SegmentedControl label={t("topbar.notifications")} value={filter} onChange={(val) => setFilter(val as "all" | "unread")} size="sm">
          <SegmentedControlItem value="all" label={t("topbar.notificationsAllTab", { count: items.length })} />
          <SegmentedControlItem value="unread" label={t("topbar.notificationsUnreadTab", { count: unread })} />
        </SegmentedControl>
        <HStack gap={2} vAlign="center">
          {unread > 0 ? (
            <Button label={t("pages.notifications.markAll")} variant="secondary" size="sm" isDisabled={busy} onClick={() => void markAllRead()} />
          ) : null}
          <Button
            label={t("topbar.notificationsSettings")}
            variant="ghost"
            size="sm"
            href={notificationsHref}
            onClick={() => setModalOpen(false)}
          />
        </HStack>
      </HStack>

      {filteredItems.length === 0 ? (
        <EmptyState isCompact title={t("pages.notifications.emptyTitle")} description={t("pages.notifications.emptyDesc")} />
      ) : (
        <ScrollableArea axis="block" height={400} label={t("topbar.notifications")}>
          <List hasDividers density="spacious" edge="flush" aria-label={t("topbar.notifications")}>
            {filteredItems.map((item) => (
              <ListItem
                key={item.id}
                align="start"
                startContent={
                  <StatusDot
                    variant={item.readAt ? "neutral" : "accent"}
                    label={item.readAt ? t("pages.notifications.read") : t("status.unread")}
                  />
                }
                label={<Text weight={item.readAt ? "normal" : "semibold"}>{item.title}</Text>}
                description={
                  <VStack gap={1}>
                    {item.body ? <Text color="secondary" className="whitespace-pre-line">{item.body}</Text> : null}
                    <Text type="supporting" color="secondary">
                      {formatDateTime(new Date(item.createdAt), locale)}
                    </Text>
                  </VStack>
                }
                endContent={
                  <HStack gap={1} vAlign="center">
                    {!item.readAt ? (
                      <Button
                        label={t("topbar.notificationsMarkRead")}
                        variant="ghost"
                        size="sm"
                        onClick={() => void markRead(item, false)}
                      />
                    ) : null}
                    <Button label={t("common.open")} variant="secondary" size="sm" onClick={() => void markRead(item, true)} />
                  </HStack>
                }
              />
            ))}
          </List>
        </ScrollableArea>
      )}
    </VStack>
  );

  return (
    <>
      <Popover
        label={t("topbar.notifications")}
        isOpen={popoverOpen}
        onOpenChange={(open) => {
          setPopoverOpen(open);
          if (open) void reload();
        }}
        alignment="end"
        placement="below"
        padding={0}
        presentation="adaptive"
        content={popoverBody}>
        <IconButton
          label={unread > 0 ? t("topbar.notificationsUnread", { count: unread }) : t("topbar.notifications")}
          tooltip={t("topbar.notifications")}
          variant="ghost"
          size="sm"
          icon={
            <HStack gap={1} vAlign="center">
              <Icon icon={ICONS.notifications} />
              {unread > 0 ? <Badge label={unread} variant="info" /> : null}
            </HStack>
          }
          width="auto"
        />
      </Popover>

      {isPhone ? (
        <BottomSheet
          isOpen={modalOpen}
          onOpenChange={setModalOpen}
          label={t("topbar.notifications")}
          purpose="info"
          height="full"
          padding={4}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={3} accessibilityLevel={2}>
                {t("topbar.notifications")}
              </Heading>
              <Text type="supporting" color="secondary">
                {t("topbar.notificationsSubtitle")}
              </Text>
            </VStack>
            {modalContent}
          </VStack>
        </BottomSheet>
      ) : (
        <Dialog isOpen={modalOpen} onOpenChange={setModalOpen} purpose="info" width={720}>
          <Layout
            height="auto"
            header={
              <DialogHeader
                title={t("topbar.notifications")}
                subtitle={t("topbar.notificationsSubtitle")}
                onOpenChange={setModalOpen}
              />
            }
            content={<LayoutContent>{modalContent}</LayoutContent>}
            footer={
              <LayoutFooter padding={3} hasDivider>
                <HStack hAlign="end">
                  <Button label={t("common.back")} variant="ghost" onClick={() => setModalOpen(false)} />
                </HStack>
              </LayoutFooter>
            }
          />
        </Dialog>
      )}
    </>
  );
}
