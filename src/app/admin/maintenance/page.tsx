import type { Metadata } from "next";
import { REQUEST_LIST_STATES, type RequestListState } from "@/domain/maintenance-request";
import { categoryLabel } from "@/i18n/dictionaries";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listMaintenanceFilterOptions, listMaintenanceRequests } from "@/modules/maintenance";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { Link, Section, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { RequestFilters } from "@/ui/request-filters";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

export const metadata: Metadata = { title: "Maintenance" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;
const idOf = (value: string | undefined) => (value && isUuid(value) ? value : undefined);
const dayOf = (value: string | undefined) => {
  const date = value ? new Date(`${value}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
};

// Every maintenance request (MRQ-01), newest first, narrowed by the filters in
// the address (MRQ-02). A value that makes no sense is ignored.
export default async function MaintenancePage({ searchParams }: PageProps<"/admin/maintenance">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const params = await searchParams;
  const state = one(params.state);
  const filter = {
    state: state && state in REQUEST_LIST_STATES ? (state as RequestListState) : undefined,
    customerId: idOf(one(params.customer)),
    buildingId: idOf(one(params.building)),
    assigneeId: idOf(one(params.person)),
    from: dayOf(one(params.from)),
    to: dayOf(one(params.to)),
  };
  const filtered = Object.values(filter).some(Boolean);
  const [requests, options] = await orNotFound(
    Promise.all([listMaintenanceRequests(session.ctx, filter), listMaintenanceFilterOptions(session.ctx)]),
  );
  const nothingYet = requests.length === 0 && !filtered;

  return (
    <Page title={t("pages.maintenance.title")}>
      {nothingYet ? null : (
        <Section padding={4} role="region" aria-label={t("common.filters")}>
          <RequestFilters
            key={JSON.stringify(params)}
            values={{
              state: filter.state,
              customer: filter.customerId,
              building: filter.buildingId,
              person: filter.assigneeId,
              from: filter.from?.toISOString().slice(0, 10),
              to: filter.to?.toISOString().slice(0, 10),
            }}
            customers={options.customers.map((entry) => ({ value: entry.id, label: entry.name }))}
            buildings={options.buildings.map((entry) => ({ value: entry.id, label: entry.name }))}
            people={options.people.map((entry) => ({ value: entry.id, label: entry.name }))}
          />
        </Section>
      )}
      {nothingYet ? (
        <EmptyState title={t("pages.maintenance.emptyTitle")} description={t("pages.maintenance.emptyDesc")} />
      ) : requests.length === 0 ? (
        <EmptyState
          compact
          title={t("pages.maintenance.noMatchTitle")}
          description={t("pages.maintenance.noMatchDesc")}
          actionLabel={t("common.clearFilters")}
          actionHref="/admin/maintenance"
        />
      ) : (
        <TableRegion label={`${t("pages.maintenance.title")} (${requests.length})`}>
          <DataTable
            label={t("pages.maintenance.title")}
            columns={[
              { key: "request", header: t("col.request"), grow: 2, minWidth: 180 },
              { key: "place", header: t("col.clientPlace"), grow: 2.6, minWidth: 234 },
              { key: "asked", header: t("col.askedFor"), grow: 1.5, minWidth: 135 },
              { key: "visit", header: t("col.appointment"), grow: 1.8, minWidth: 162 },
              { key: "urgency", header: t("col.urgency"), grow: 1.5, minWidth: 135 },
              { key: "status", header: t("col.status"), grow: 2.2, minWidth: 198 },
            ]}
            rows={requests.map((request) => ({
              id: request.id,
              cells: {
                request: (
                  <VStack gap={0}>
                    <Link href={`/admin/maintenance/${request.id}`} className="font-condensed tabular-nums">
                      {request.reference}
                    </Link>
                    <Text type="supporting" color="secondary">
                      {categoryLabel(request.category, locale)}
                    </Text>
                  </VStack>
                ),
                place: (
                  <VStack gap={0}>
                    <Text>{request.customerName}</Text>
                    <Text type="supporting" color="secondary">
                      {request.buildingName}, {request.elevatorReference}
                    </Text>
                  </VStack>
                ),
                asked: (
                  <VStack gap={0}>
                    <Text>{formatDate(request.preferredDate, locale)}</Text>
                    <Text type="supporting" color="secondary">
                      {request.plannedByCompany
                        ? locale === "fr"
                          ? "planifiée (contrat)"
                          : "planned by us"
                        : `${locale === "fr" ? "reçue" : "sent"} ${formatDate(request.createdAt, locale)}`}
                    </Text>
                  </VStack>
                ),
                visit: request.visit ? (
                  <VStack gap={0}>
                    <Text>{formatDate(request.visit.scheduledDate, locale)}</Text>
                    <Text type="supporting" color="secondary">
                      {request.visit.assigneeName ?? t("common.unassigned")}
                    </Text>
                  </VStack>
                ) : (
                  <Text color="secondary">{t("common.notSet")}</Text>
                ),
                urgency: <StatusBadge status={`urgency.${request.urgency}`} />,
                status: <StatusBadge status={request.visit ? `visit.${request.visit.status}` : `request.${request.status}`} />,
              },
            }))}
          />
        </TableRegion>
      )}
    </Page>
  );
}
