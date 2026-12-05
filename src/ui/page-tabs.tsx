"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Tab, TabList } from "@astryxdesign/core/TabList";

export type PageTab = { value: string; label: string; href: string; count?: number };

// The parts of one record (a project: overview, tasks, team…), one at a time.
// Each tab is a link, so a part can be bookmarked, shared and reloaded.
export function PageTabs({ label, tabs, value }: { label: string; tabs: PageTab[]; value: string }) {
  return (
    <TabList value={value} onChange={() => {}} hasDivider aria-label={label}>
      {tabs.map((tab) => (
        <Tab
          key={tab.value}
          value={tab.value}
          label={tab.label}
          href={tab.href}
          endContent={tab.count ? <Badge label={tab.count} variant="neutral" /> : undefined}
        />
      ))}
    </TabList>
  );
}
