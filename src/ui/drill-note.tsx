import { Banner, Button } from "./ds";

// The line above a list opened from a dashboard chart: what the list is
// narrowed to, with the way back to the whole list. Used for the filters the
// list's own filter bar does not offer (a stage, a category, a type...).
export function DrillNote({ title, description, clearLabel, clearHref }: { title: string; description?: string; clearLabel: string; clearHref: string }) {
  return <Banner status="info" title={title} description={description} endContent={<Button label={clearLabel} href={clearHref} variant="secondary" size="sm" />} />;
}
