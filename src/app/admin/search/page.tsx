import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { searchEverything } from "@/modules/search";
import { SearchBox } from "@/ui/audit-filters";
import { Card, Link, Text } from "@/ui/ds";
import { EmptyState, Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { RecordRows } from "@/ui/work-lists";

export const metadata: Metadata = { title: "Search" };

type Hit = { id: string; name: string; detail: string };

function Hits({ title, hits, href }: { title: string; hits: Hit[]; href: (id: string) => string }) {
  if (hits.length === 0) return null;
  return (
    <Panel title={`${title} (${hits.length})`} isRegion regionLabel={title}>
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
  const session = await requireArea("admin");
  const params = await searchParams;
  const typed = Array.isArray(params.q) ? params.q[0] : (params.q ?? "");
  const found = await searchEverything(session.ctx, typed);
  const total = found.projects.length + found.tasks.length + found.elevators.length + found.customers.length;
  return (
    <Page title="Search">
      <Card role="region" aria-label="Search">
        <SearchBox q={found.q} />
      </Card>
      {found.q.length >= 2 && total === 0 ? <EmptyState title="Nothing found" description={`Nothing you may open matches "${found.q}". Try a shorter word or a reference.`} /> : null}
      <Hits title="Projects" hits={found.projects} href={(id) => `/admin/projects/${id}`} />
      <Hits title="Tasks" hits={found.tasks} href={(id) => `/admin/tasks/${id}`} />
      <Hits title="Elevators" hits={found.elevators} href={(id) => `/admin/elevators/${id}`} />
      <Hits title="Customers" hits={found.customers} href={(id) => `/admin/customers/${id}`} />
    </Page>
  );
}
