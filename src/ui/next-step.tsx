import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";

// What moves this record forward, in one sentence and one button
// (docs/DESIGN_SYSTEM.md §7.2). Amber (the warning colour of the theme) when
// the action belongs to the person looking; neutral when someone else holds it.
export function NextStep({
  title,
  text,
  action,
  isMine,
}: {
  title: string;
  text?: string;
  action?: { label: string; href: string };
  isMine: boolean;
}) {
  return (
    <Banner
      status={isMine ? "warning" : "info"}
      title={title}
      description={text}
      endContent={action ? <Button label={action.label} href={action.href} variant={isMine ? "primary" : "secondary"} size="sm" /> : undefined}
    />
  );
}
