import { getEmployeeWorkHistory } from "@/modules/dashboard";
import { requireArea } from "@/modules/identity/session";
import { getEmployee, grantableRoles } from "@/modules/identity";
import { AccountStatusForm, OneButtonForm, ProfileForm, RolesForm, TemporaryPasswordForm } from "@/ui/account-forms";
import { Banner, Divider, Grid, Text, VStack } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { WorkHistory } from "@/ui/work-history";
import { orNotFound } from "../../form-helpers";
import {
  resetLinkAction,
  setActiveAction,
  setRolesAction,
  temporaryPasswordAction,
  updateProfileAction,
} from "../actions";
import { getTranslator, pageTitle } from "@/i18n/server";
import { labelFor } from "@/i18n/dictionaries";

export const generateMetadata = pageTitle("meta.employee");

export default async function EmployeePage({ params, searchParams }: PageProps<"/admin/employees/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const { created, tab: requested } = await searchParams;
  const tab = requested === "history" ? "history" : "account";
  const employee = await orNotFound(getEmployee(session.ctx, id));
  const history = tab === "history" ? await orNotFound(getEmployeeWorkHistory(session.ctx, id)) : null;
  const isSelf = employee.id === session.user.id;
  const base = `/admin/employees/${employee.id}`;

  return (
    <Page
      title={employee.fullName}
      crumbs={[{ label: t("pages.employees.title"), href: "/admin/employees" }]}
      meta={
        <>
          <StatusBadge status={employee.status} />
          <Text color="secondary">{employee.email}</Text>
          {employee.username ? <Text color="secondary">{t("emp.username", { name: employee.username })}</Text> : null}
          {employee.service ? (
            <Text color="secondary">
              {[labelFor("service", employee.service, locale), employee.specialty ? labelFor("specialty", employee.specialty, locale) : null]
                .filter(Boolean)
                .join(", ")}
            </Text>
          ) : null}
        </>
      }>
      {created ? <Banner status="success" title={t("emp.created")} /> : null}
      <PageTabs
        label={t("emp.tabs")}
        value={tab}
        tabs={[
          { value: "account", label: t("cust.account"), href: base },
          { value: "history", label: t("emp.history"), href: `${base}?tab=history` },
        ]}
      />

      {history ? (
        <WorkHistory history={history} />
      ) : (
        <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
          <Panel title={t("emp.profile")} isRegion>
            <ProfileForm action={updateProfileAction.bind(null, employee.id)} profile={employee} />
          </Panel>

          <VStack gap={5}>
            {isSelf ? null : (
              <Panel title={t("acct.rolesAndService")} isRegion>
                <RolesForm
                  action={setRolesAction.bind(null, employee.id)}
                  grantable={grantableRoles(session.ctx)}
                  selected={employee.roles}
                  placement={{ service: employee.service, specialty: employee.specialty }}
                />
              </Panel>
            )}

            <Panel title={t("emp.signIn")} isRegion>
              <OneButtonForm action={resetLinkAction.bind(null, employee.id)} label={t("emp.resetLink")} />
              <Divider />
              <TemporaryPasswordForm action={temporaryPasswordAction.bind(null, employee.id)} />
            </Panel>

            {isSelf ? null : (
              <Panel title={t("emp.status")} isRegion>
                <AccountStatusForm action={setActiveAction.bind(null, employee.id)} status={employee.status} />
              </Panel>
            )}
          </VStack>
        </Grid>
      )}
    </Page>
  );
}
