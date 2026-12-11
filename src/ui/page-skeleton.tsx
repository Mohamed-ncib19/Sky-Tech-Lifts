"use client";

import { Skeleton } from "@astryxdesign/core/Skeleton";
import { usePreferences } from "@/i18n/client";
import { VStack } from "./ds";

// What a page looks like while it loads: the title, a line of context and a
// framed list of rows, so the layout does not jump when the page arrives.
export function PageSkeleton() {
  const { t } = usePreferences();
  return (
    <VStack gap={6} role="status" aria-label={t("common.loading")}>
      <VStack gap={2}>
        <Skeleton width={120} height={14} />
        <Skeleton width={320} height={28} />
        <Skeleton width={220} height={16} />
      </VStack>
      <VStack gap={2}>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} width="100%" height={40} />
        ))}
      </VStack>
    </VStack>
  );
}
