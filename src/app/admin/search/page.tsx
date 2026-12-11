import { requireArea } from "@/modules/identity/session";
import { searchEverything } from "@/modules/search";
import { SearchBox } from "@/ui/audit-filters";
import { Card, Link, Text } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { RecordRows } from "@/ui/work-lists";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("search.title");

type Hit = { id: string; name: string; detail: string };

function Hits({ title, hits, href }: { title: string; hits: Hit[]; href: (id: string) => string }) {
  if (hits.length === 0) return null;
  return (
    <Panel title={`${title} (${hits.length})`} isRegion regionLabel={title} flush>
      <RecordRows
        label={title}
        rows={hits.map((hit) => ({
          id: hit.id,
          title: <Link href={href(hit.id)}>{hit.name}</Link>,
          detail: hit.detail ? (
            <Text type="supporting" color="secondary">
              {hit.detail}
            </Text>
          ) : undefined,
        }))}
      />
    </Panel>
  );
}

// Search across projects, tasks, elevators and customers (X-006). Every
// result is one the person may already open.
export default async function SearchPage({ searchParams }: PageProps<"/admin/search">) {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const typed = Array.isArray(params.q) ? params.q[0] : (params.q ?? "");
  const found = await searchEverything(session.ctx, typed);
  const total = found.projects.length + found.tasks.length + found.elevators.length + found.customers.length;
  return (
    <Page title={t("search.title")}>
      <Card role="region" aria-label={t("search.title")}>
        <SearchBox q={found.q} />
      </Card>
      {found.q.length >= 2 && total === 0 ? <EmptyState title={t("search.nothingTitle")} description={t("search.nothingDesc", { q: found.q })} /> : null}
      <Hits title={t("search.projects")} hits={found.projects} href={(id) => `/admin/projects/${id}`} />
      <Hits title={t("search.tasks")} hits={found.tasks} href={(id) => `/admin/tasks/${id}`} />
      <Hits title={t("search.elevators")} hits={found.elevators} href={(id) => `/admin/elevators/${id}`} />
      <Hits title={t("search.customers")} hits={found.customers} href={(id) => `/admin/customers/${id}`} />
    </Page>
  );
}
