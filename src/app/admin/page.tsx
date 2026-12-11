import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { Button, VStack } from "@/ui/ds";
import { formatTodayHeading } from "@/ui/format";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { FinanceBoard } from "./_dashboard/finance-board";
import { FleetBoard } from "./_dashboard/fleet-board";
import { MaintenanceBoard } from "./_dashboard/maintenance-board";
import { OverviewBoard } from "./_dashboard/overview";
import { ProjectsBoard } from "./_dashboard/projects-board";
import { YearPicker, yearsAround, type DashboardView } from "./_dashboard/shared";

export const generateMetadata = pageTitle("meta.today");

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

// "Today", the office home: the operations board (Overview), and one tab of
// statistics per area (projects, maintenance, money, fleet and team), each
// for a chosen year where the figures have one. A tab is offered only to
// someone allowed to read what it shows; the services check again.
export default async function AdminHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, { locale, t }, params] = await Promise.all([requireArea("admin"), getTranslator(), searchParams]);
  const ctx = session.ctx;
  const seesProjects = can(ctx, "project.view_all");
  const seesMaint = ctx.userType === "internal" && (can(ctx, "maintenance.request.review") || can(ctx, "maintenance.view_all"));
  const seesMoney = can(ctx, "finance.view");

  const tabs: { value: DashboardView; label: string; yearly: boolean; shown: boolean }[] = [
    { value: "overview", label: t("stats.tab.overview"), yearly: false, shown: true },
    { value: "projects", label: t("stats.tab.projects"), yearly: true, shown: seesProjects },
    { value: "maintenance", label: t("stats.tab.maintenance"), yearly: true, shown: seesMaint },
    { value: "finance", label: t("stats.tab.finance"), yearly: true, shown: seesMoney },
    { value: "fleet", label: t("stats.tab.fleet"), yearly: false, shown: seesProjects || seesMaint },
  ];
  const allowed = tabs.filter((tab) => tab.shown);
  const view = allowed.find((tab) => tab.value === one(params.view)) ?? allowed[0];
  const years = yearsAround();
  const asked = Number.parseInt(one(params.year) ?? "", 10);
  const year = years.includes(asked) ? asked : years[0];

  const firstName = session.user.fullName.split(" ")[0];
  const canCreate = can(ctx, "project.create");

  return (
    <Page
      title={t("greeting.welcomeBack", { name: firstName })}
      subtitle={`${formatTodayHeading(new Date(), locale)} · ${t("dash.welcome")}`}
      actions={
        <>
          {allowed.length > 1 ? (
            <PageTabs
              label={t("stats.tabs")}
              value={view.value}
              tabs={allowed.map((tab) => ({
                value: tab.value,
                label: tab.label,
                href: tab.value === "overview" ? "/admin" : tab.yearly ? `/admin?view=${tab.value}&year=${year}` : `/admin?view=${tab.value}`,
              }))}
            />
          ) : null}
          {canCreate ? <Button label={t("dash.newProject")} href="/admin/projects/new" variant="primary" /> : null}
        </>
      }>
      {/* The views sit beside the title, so the overview fits on one screen. */}
      <VStack gap={4}>
        {view.yearly ? <YearPicker view={view.value} year={year} label={t("stats.year")} /> : null}
        {view.value === "projects" ? (
          <ProjectsBoard ctx={ctx} year={year} />
        ) : view.value === "maintenance" ? (
          <MaintenanceBoard ctx={ctx} year={year} />
        ) : view.value === "finance" ? (
          <FinanceBoard ctx={ctx} year={year} />
        ) : view.value === "fleet" ? (
          <FleetBoard ctx={ctx} />
        ) : (
          <OverviewBoard ctx={ctx} />
        )}
      </VStack>
    </Page>
  );
}
