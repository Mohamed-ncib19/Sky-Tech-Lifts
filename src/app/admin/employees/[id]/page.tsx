import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { getEmployee, grantableRoles } from "@/server/services/accounts";
import { AccountStatusForm, OneButtonForm, ProfileForm, RolesForm, TemporaryPasswordForm } from "@/ui/account-forms";
import { Banner, Divider, Grid, HStack, Text, VStack } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import {
  resetLinkAction,
  setActiveAction,
  setRolesAction,
  temporaryPasswordAction,
  updateProfileAction,
} from "../actions";

export const metadata: Metadata = { title: "Employee" };

export default async function EmployeePage({ params, searchParams }: PageProps<"/admin/employees/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { created } = await searchParams;
  const employee = await orNotFound(getEmployee(session.ctx, id));
  const isSelf = employee.id === session.user.id;

  return (
    <Page title={employee.fullName} crumbs={[{ label: "Employees", href: "/admin/employees" }]}>
      {created ? (
        <Banner status="success" title="Account created. They must change the initial password at first sign-in." />
      ) : null}
      <HStack gap={3} vAlign="center" wrap="wrap">
        <StatusBadge status={employee.status} />
        <Text color="secondary">{employee.email}</Text>
        {employee.username ? <Text color="secondary">Username: {employee.username}</Text> : null}
      </HStack>

      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4} align="start">
        <Panel title="Profile">
          <ProfileForm action={updateProfileAction.bind(null, employee.id)} profile={employee} />
        </Panel>

        <VStack gap={4}>
          {isSelf ? null : (
            <Panel title="Roles">
              <RolesForm
                action={setRolesAction.bind(null, employee.id)}
                grantable={grantableRoles(session.ctx)}
                selected={employee.roles}
              />
            </Panel>
          )}

          <Panel title="Sign-in">
            <OneButtonForm action={resetLinkAction.bind(null, employee.id)} label="Create a password reset link" />
            <Divider />
            <TemporaryPasswordForm action={temporaryPasswordAction.bind(null, employee.id)} />
          </Panel>

          {isSelf ? null : (
            <Panel title="Account status">
              <AccountStatusForm action={setActiveAction.bind(null, employee.id)} status={employee.status} />
            </Panel>
          )}
        </VStack>
      </Grid>
    </Page>
  );
}
