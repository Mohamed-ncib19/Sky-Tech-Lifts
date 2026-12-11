import { REQUEST_CATEGORIES, REQUEST_LIST_STATES, type RequestCategory, type RequestListState } from "@/domain/maintenance-request";
import { categoryLabel } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listMaintenanceFilterOptions, listMaintenanceRequests } from "@/modules/maintenance";
import { isUuid } from "@/server/validation";
import { DataTable, TableRegion } from "@/ui/data-table";
import { IconDisc } from "@/ui/dashboard-widgets";
import { HStack, Link, Text, VStack } from "@/ui/ds";
import { formatDate } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { DrillNote } from "@/ui/drill-note";
import { RequestFilters } from "@/ui/request-filters";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";

// The tile beside each request takes the colour of its urgency, as in the list mockup.
const URGENCY_TILE: Record<string, "red" | "orange" | "blue" | "teal"> = { emergency: "red", high: "orange", normal: "blue", low: "teal" };

export const generateMetadata = pageTitle("pages.maintenance.title");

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
  const category = one(params.category);
  const filter = {
    category: category && category in REQUEST_CATEGORIES ? (category as RequestCategory) : undefined,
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

  const filters = (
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
  );

  return (
    <Page title={t("pages.maintenance.title")} subtitle={t("pages.maintenance.subtitle")}>
      {filter.category ? (
        <DrillNote
          title={t("drill.category", { category: categoryLabel(filter.category, locale) })}
          description={t("drill.fromDashboard")}
          clearLabel={t("drill.showAll")}
          clearHref="/admin/maintenance"
        />
      ) : null}
      {nothingYet ? (
        <EmptyState title={t("pages.maintenance.emptyTitle")} description={t("pages.maintenance.emptyDesc")} />
      ) : requests.length === 0 ? (
        <TableRegion label={t("pages.maintenance.title")} toolbar={filters} count={0}>
          <EmptyState
            compact
            title={t("pages.maintenance.noMatchTitle")}
            description={t("pages.maintenance.noMatchDesc")}
            actionLabel={t("common.clearFilters")}
            actionHref="/admin/maintenance"
          />
        </TableRegion>
      ) : (
        <TableRegion label={t("pages.maintenance.title")} toolbar={filters} count={requests.length}>
          <DataTable
            label={t("pages.maintenance.title")}
            columns={[
              { key: "request", header: t("col.request"), grow: 2, minWidth: 200 },
              { key: "place", header: t("col.clientPlace"), grow: 2.6, minWidth: 210 },
              { key: "asked", header: t("col.askedFor"), grow: 1.5, minWidth: 135 },
              { key: "visit", header: t("col.appointment"), grow: 1.8, minWidth: 162 },
              { key: "urgency", header: t("col.urgency"), grow: 1.5, minWidth: 135 },
              { key: "status", header: t("col.status"), grow: 2.2, minWidth: 198 },
            ]}
            rows={requests.map((request) => ({
              id: request.id,
              cells: {
                request: (
                  <HStack gap={3} vAlign="center" wrap="nowrap">
                    <IconDisc icon="maintenance" color={URGENCY_TILE[request.urgency] ?? "blue"} size={40} solid shape="tile" />
                    <VStack gap={0}>
                      <Link href={`/admin/maintenance/${request.id}`} className="font-condensed tabular-nums">
                        {request.reference}
                      </Link>
                      <Text type="supporting" color="secondary">
                        {categoryLabel(request.category, locale)}
                      </Text>
                    </VStack>
                  </HStack>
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
                      {request.plannedByCompany ? t("maint.plannedByUs") : t("maint.sentOn", { date: formatDate(request.createdAt, locale) })}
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
