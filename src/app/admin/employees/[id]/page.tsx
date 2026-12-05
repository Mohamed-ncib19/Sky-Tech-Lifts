import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NotFoundError } from "@/server/errors";
import { requireArea } from "@/server/auth/session";
import { getEmployee, grantableRoles } from "@/server/services/accounts";
import { AccountStatusForm, OneButtonForm, ProfileForm, RolesForm, TemporaryPasswordForm } from "@/ui/account-forms";
import { PageHeader } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import {
  resetLinkAction,
  setActiveAction,
  setRolesAction,
  temporaryPasswordAction,
  updateProfileAction,
} from "../actions";

export const metadata: Metadata = { title: "Employee" };

export default async function UserPage({ params, searchParams }: PageProps<"/admin/employees/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const { created } = await searchParams;

  const employee = await getEmployee(session.ctx, id).catch((error) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const isSelf = employee.id === session.user.id;

  return (
    <>
      <PageHeader title={employee.fullName}>
        <Link href="/admin/employees" className="btn-quiet">
          Back to employees
        </Link>
      </PageHeader>
      {created ? <p className="notice-ok mb-4">Account created. They must change the initial password at first sign-in.</p> : null}
      <p className="mb-6 flex flex-wrap items-center gap-3 text-steel-600">
        <StatusBadge status={employee.status} />
        <span>{employee.email}</span>
        {employee.username ? <span>Username: {employee.username}</span> : null}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel px-5 py-5" aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="mb-4 text-lg">Profile</h2>
          <ProfileForm action={updateProfileAction.bind(null, employee.id)} profile={employee} />
        </section>

        <div className="space-y-6">
          {isSelf ? null : (
            <section className="panel px-5 py-5" aria-labelledby="roles-heading">
              <h2 id="roles-heading" className="mb-4 text-lg">Roles</h2>
              <RolesForm
                action={setRolesAction.bind(null, employee.id)}
                grantable={grantableRoles(session.ctx)}
                selected={employee.roles}
              />
            </section>
          )}

          <section className="panel space-y-5 px-5 py-5" aria-labelledby="access-heading">
            <h2 id="access-heading" className="text-lg">Sign-in</h2>
            <OneButtonForm
              action={resetLinkAction.bind(null, employee.id)}
              label="Create a password reset link"
              pendingLabel="Creating…"
            />
            <TemporaryPasswordForm action={temporaryPasswordAction.bind(null, employee.id)} />
          </section>

          {isSelf ? null : (
            <section className="panel px-5 py-5" aria-labelledby="status-heading">
              <h2 id="status-heading" className="mb-2 text-lg">Account status</h2>
              <AccountStatusForm action={setActiveAction.bind(null, employee.id)} status={employee.status} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
