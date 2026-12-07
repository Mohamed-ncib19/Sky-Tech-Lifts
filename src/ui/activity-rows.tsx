"use client";

import { usePreferences } from "@/i18n/client";
import { Link, Text } from "./ds";
import { formatDateTime } from "./format";
import { RecordRows } from "./work-lists";

export type ActivityLine = { id: string; at: Date; actorName: string | null; text: string; project?: { id: string; name: string } | null };

// Lines of the activity feed: what was done, then who did it and when. With
// `showProject`, a line that belongs to a project links to it.
export function ActivityRows({ label, lines, showProject }: { label: string; lines: ActivityLine[]; showProject?: boolean }) {
  const { locale, t } = usePreferences();
  return (
    <RecordRows
      label={label}
      rows={lines.map((line) => ({
        id: line.id,
        title: <Text>{line.text}</Text>,
        detail: (
          <Text type="supporting" color="secondary">
            {line.actorName ?? t("common.system")}, {formatDateTime(line.at, locale)}
            {showProject && line.project ? (
              <>
                {" · "}
                <Link href={`/admin/projects/${line.project.id}`}>{line.project.name}</Link>
              </>
            ) : null}
          </Text>
        ),
      }))}
    />
  );
}
