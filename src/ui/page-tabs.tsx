"use client";

import { useRouter } from "next/navigation";
import { Badge } from "@astryxdesign/core/Badge";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { usePreferences } from "@/i18n/client";
import { HStack } from "./ds";

export type PageTab = { value: string; label: string; href: string; count?: number };

// Tabs shown before the rest fold under "More" (docs/DESIGN_SYSTEM.md §7.8).
const VISIBLE = 5;

// The parts of one record (a project: overview, tasks, team…), one at a time.
// Each tab is a link, so a part can be bookmarked, shared and reloaded.
// Five show; the others sit in a "More" menu. The open part always shows,
// taking the last visible place when it is one of the folded ones.
export function PageTabs({ label, tabs, value }: { label: string; tabs: PageTab[]; value: string }) {
  const router = useRouter();
  const { t } = usePreferences();
  let shown = tabs.slice(0, VISIBLE);
  let folded = tabs.slice(VISIBLE);
  const current = folded.find((tab) => tab.value === value);
  if (current) {
    shown = [...tabs.slice(0, VISIBLE - 1), current];
    folded = tabs.filter((tab) => !shown.includes(tab));
  }
  return (
    <HStack gap={2} vAlign="center">
      <TabList value={value} onChange={() => {}} hasDivider aria-label={label}>
        {shown.map((tab) => (
          <Tab
            key={tab.value}
            value={tab.value}
            label={tab.label}
            href={tab.href}
            endContent={tab.count ? <Badge label={tab.count} variant="neutral" /> : undefined}
          />
        ))}
      </TabList>
      {folded.length > 0 ? (
        <MoreMenu
          label={`${t("common.moreParts")}: ${folded.map((tab) => tab.label).join(", ")}`}
          alignment="end"
          items={folded.map((tab) => ({ id: tab.value, label: tab.count ? `${tab.label} (${tab.count})` : tab.label, onClick: () => router.push(tab.href) }))}
        />
      ) : null}
    </HStack>
  );
}
