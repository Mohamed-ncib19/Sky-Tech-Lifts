import { Skeleton } from "@astryxdesign/core/Skeleton";
import { VStack } from "./ds";

// What a page looks like while it loads (docs/DESIGN_SYSTEM.md §10): the
// title, a toolbar line and eight rows, so the layout does not jump.
export function PageSkeleton() {
  return (
    <VStack gap={6} role="status" aria-label="Loading">
      <Skeleton width={280} height={32} />
      <Skeleton width="60%" height={36} />
      <VStack gap={2}>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} width="100%" height={40} />
        ))}
      </VStack>
    </VStack>
  );
}
