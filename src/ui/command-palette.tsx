"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { CommandPalette } from "@astryxdesign/core/CommandPalette";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import type { SearchSource } from "@astryxdesign/core/Typeahead";
import { HStack, Text, VStack } from "./ds";
import { ICONS } from "./icons";
import { usePreferences } from "@/i18n/client";

type Hit = { id: string; label: string; auxiliaryData: { group: string; detail?: string } };
export type PaletteLink = { href: string; label: string };

// One place to go anywhere (docs/DESIGN_SYSTEM.md §5.3): Ctrl K or ⌘ K, or the
// search field of the top bar. Empty, it offers the pages and what the person
// may create; typed, it finds records by name or reference.
export function CommandSearch({
  search,
  pages,
  create,
  isCompact,
}: {
  search: (query: string) => Promise<{ id: string; label: string; detail: string; group: string }[]>;
  pages: PaletteLink[];
  create: PaletteLink[];
  isCompact: boolean;
}) {
  const router = useRouter();
  const { t } = usePreferences();
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const createLabel = t("topbar.searchGroup.create");
  const gotoLabel = t("topbar.searchGroup.goto");
  const newPrefix = t("action.new");

  const source = useMemo<SearchSource<Hit>>(
    () => ({
      bootstrap: () => [
        ...create.map((link) => ({ id: link.href, label: `${newPrefix} ${link.label.toLowerCase()}`, auxiliaryData: { group: createLabel } })),
        ...pages.map((link) => ({ id: link.href, label: link.label, auxiliaryData: { group: gotoLabel } })),
      ],
      search: async (query) => {
        const typed = query.trim();
        if (typed.length < 2) return [];
        const words = typed.toLowerCase();
        const shortcuts = [
          ...create
            .filter((link) => `${newPrefix} ${link.label}`.toLowerCase().includes(words))
            .map((link) => ({ id: link.href, label: `${newPrefix} ${link.label.toLowerCase()}`, auxiliaryData: { group: createLabel } })),
          ...pages.filter((link) => link.label.toLowerCase().includes(words)).map((link) => ({ id: link.href, label: link.label, auxiliaryData: { group: gotoLabel } })),
        ];
        const hits = await search(typed);
        return [...hits.map((hit) => ({ id: hit.id, label: hit.label, auxiliaryData: { group: hit.group, detail: hit.detail } })), ...shortcuts];
      },
    }),
    [search, pages, create, createLabel, gotoLabel, newPrefix],
  );

  return (
    <>
      {isCompact ? (
        <IconButton label={t("common.search")} tooltip={`${t("common.search")} (Ctrl K)`} variant="ghost" icon={<Icon icon={ICONS.search} />} onClick={() => setOpen(true)} />
      ) : (
        <Button label={t("topbar.searchLong")} variant="secondary" icon={<Icon icon={ICONS.search} />} width={360} onClick={() => setOpen(true)}>
          <HStack gap={3} vAlign="center" hAlign="between">
            <Text color="secondary">{t("topbar.search")}</Text>
            <Kbd keys="Ctrl+K" />
          </HStack>
        </Button>
      )}
      <CommandPalette
        isOpen={isOpen}
        onOpenChange={setOpen}
        searchSource={source}
        label={t("topbar.searchLabel")}
        emptyBootstrapText={t("topbar.searchEmpty")}
        emptySearchText={t("topbar.searchNoResults")}
        renderItem={(item) => (
          <VStack gap={0}>
            <Text>{item.label}</Text>
            {item.auxiliaryData.detail ? (
              <Text type="supporting" color="secondary">
                {item.auxiliaryData.detail}
              </Text>
            ) : null}
          </VStack>
        )}
        onValueChange={(href) => {
          setOpen(false);
          router.push(href);
        }}
      />
    </>
  );
}
