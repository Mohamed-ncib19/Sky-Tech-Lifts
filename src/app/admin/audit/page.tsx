import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { AUDIT_KINDS, listAuditEntries } from "@/modules/activity";
import { listEmployees } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { isUuid } from "@/server/validation";
import { AuditFilters } from "@/ui/audit-filters";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Button, HStack, Link, Section, Text, VStack } from "@/ui/ds";
import { formatDateTime } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Audit log" };

const PAGE = 100;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

// Every recorded change, newest first (P7-003): who, when, what. Read-only:
// the log cannot be edited by anyone.
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const kind = one(params.kind);
  const person = one(params.person);
  const beforeText = one(params.before);
  const before = beforeText && !Number.isNaN(Date.parse(beforeText)) ? new Date(beforeText) : undefined;
  const filter = { entityType: kind && kind in AUDIT_KINDS ? kind : undefined, actorId: person && isUuid(person) ? person : undefined };
  const entries = await orNotFound(listAuditEntries(session.ctx, { ...filter, before }, PAGE));
  // The people filter needs the right to see employees; without it the filter is left out.
  const people = await listEmployees(session.ctx).catch(() => []);
  const older = new URLSearchParams({ ...(filter.entityType ? { kind: filter.entityType } : {}), ...(filter.actorId ? { person: filter.actorId } : {}) });
  if (entries.length === PAGE) older.set("before", entries[entries.length - 1].at.toISOString());

  return (
    <Page title={t("pages.audit.title")}>
      <Section padding={4} role="region" aria-label={t("common.filters")}>
        <AuditFilters
          key={JSON.stringify(filter)}
          values={{ kind: filter.entityType, person: filter.actorId }}
          kinds={Object.entries(AUDIT_KINDS).map(([value, label]) => ({ value, label }))}
          people={people.map((employee) => ({ value: employee.id, label: employee.fullName }))}
        />
      </Section>
      {entries.length === 0 ? (
        <EmptyState title={t("pages.audit.emptyTitle")} description={t("pages.audit.emptyDesc")} actionLabel={t("common.clear")} actionHref="/admin/audit" />
      ) : (
        <TableRegion label={t("pages.audit.title")}>
          <DataTable
            label={t("pages.audit.title")}
            columns={[
              { key: "when", header: t("col.when"), minWidth: 150 },
              { key: "who", header: t("col.who"), minWidth: 150 },
              { key: "what", header: t("col.what"), grow: 3, minWidth: 260 },
              { key: "kind", header: t("col.record"), minWidth: 150 },
            ]}
            rows={entries.map((entry) => ({
              id: entry.id,
              cells: {
                when: formatDateTime(entry.at, locale),
                who: entry.actorName ?? t("common.system"),
                what: (
                  <VStack gap={0}>
                    <Text>{entry.text}</Text>
                    <Text type="supporting" color="secondary">
                      {entry.action}
                    </Text>
                  </VStack>
                ),
                kind: entry.project ? <Link href={`/admin/projects/${entry.project.id}`}>{entry.project.name}</Link> : entry.kind,
              },
            }))}
          />
        </TableRegion>
      )}
      <HStack gap={2}>
        {before ? (
          <Button
            label={t("pages.audit.newest")}
            href={`/admin/audit?${new URLSearchParams({ ...(filter.entityType ? { kind: filter.entityType } : {}), ...(filter.actorId ? { person: filter.actorId } : {}) })}`}
            variant="secondary"
          />
        ) : null}
        {entries.length === PAGE ? <Button label={t("pages.audit.older")} href={`/admin/audit?${older}`} variant="secondary" /> : null}
      </HStack>
    </Page>
  );
}
