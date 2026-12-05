import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import type { Area } from "@/domain/areas";
import { can, type AccessContext } from "@/server/policy/can";
import type { ResolvedSession } from "@/server/services/auth";
import { countUnreadNotifications } from "@/server/services/notifications";
import { APP_NAME } from "./app-name";
import { NavLink } from "./nav-link";

const AREA_LABEL: Record<Area, string> = { admin: "Administration", field: "Field work", portal: "Client portal" };

type NavItem = { href: string; label: string; exact?: boolean; visible: (ctx: AccessContext) => boolean };

const always = () => true;
const managesAccounts = (ctx: AccessContext) => can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");

const seesProjects = (ctx: AccessContext) => can(ctx, "project.view_all") || can(ctx, "project.assign_own");
const managesCustomers = (ctx: AccessContext) => can(ctx, "customer.manage");

// Sidebar order follows the specification (§6). A module is listed only once it
// exists and only for people allowed to use it: there are no dead links.
const NAVIGATION: Record<Area, NavItem[]> = {
  admin: [
    { href: "/admin", label: "Dashboard", exact: true, visible: always },
    { href: "/admin/projects", label: "Projects", visible: seesProjects },
    { href: "/admin/customers", label: "Clients & Buildings", visible: managesCustomers },
    { href: "/admin/employees", label: "Employees", visible: managesAccounts },
  ],
  field: [{ href: "/field", label: "Today", exact: true, visible: always }],
  portal: [{ href: "/portal", label: "Overview", exact: true, visible: always }],
};

// The frame shared by the three areas: navy sidebar and a header on wide screens,
// a compact header and bottom tabs on phones.
export async function Shell({ area, session, children }: { area: Area; session: ResolvedSession; children: ReactNode }) {
  const unread = await countUnreadNotifications(session.ctx);
  const nav = NAVIGATION[area].filter((item) => item.visible(session.ctx));
  const notificationsHref = `/${area}/notifications`;

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy text-white md:flex">
        <div className="px-5 py-5">
          <p className="text-base font-semibold leading-tight">{APP_NAME}</p>
          <p className="mt-0.5 text-sm text-white/60">{AREA_LABEL[area]}</p>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-0.5 px-3 pb-4">
          {nav.map((item) => (
            <NavLink key={item.href} href={item.href} exact={item.exact} layout="rail">
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-steel-200 bg-white px-4 py-2.5 md:px-8">
          <p className="min-w-0 truncate text-sm font-semibold md:hidden">{APP_NAME}</p>
          <p className="hidden text-sm text-steel-600 md:block">{AREA_LABEL[area]}</p>
          <div className="flex items-center gap-2">
            <Link href={notificationsHref} className="btn-quiet">
              Notifications
              {unread > 0 ? (
                <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">
                  {unread}
                  <span className="sr-only"> unread</span>
                </span>
              ) : null}
            </Link>
            <details className="relative">
              <summary className="btn-quiet cursor-pointer list-none">
                <span className="max-w-40 truncate">{session.user.fullName}</span>
              </summary>
              <div className="panel absolute right-0 z-10 mt-1 w-60 p-3 text-sm">
                <p className="truncate font-semibold">{session.user.fullName}</p>
                <p className="truncate text-steel-600">{session.user.email}</p>
                <Link href="/change-password" className="mt-3 block text-brand underline">
                  Change password
                </Link>
                <form action={logoutAction} className="mt-3">
                  <button type="submit" className="btn-quiet w-full">
                    Sign out
                  </button>
                </form>
              </div>
            </details>
          </div>
        </header>

        <main className="flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex bg-navy md:hidden">
        {nav.map((item) => (
          <NavLink key={item.href} href={item.href} exact={item.exact} layout="tab">
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export type Crumb = { label: string; href?: string };

// Page title, optional breadcrumbs, and the page's main actions.
export function PageHeader({ title, crumbs, children }: { title: string; crumbs?: Crumb[]; children?: ReactNode }) {
  return (
    <div className="mb-6">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-1 text-sm text-steel-600">
          <ol className="flex flex-wrap gap-1">
            {crumbs.map((crumb) => (
              <li key={crumb.label} className="after:ml-1 after:content-['/']">
                {crumb.href ? (
                  <Link href={crumb.href} className="hover:underline">
                    {crumb.label}
                  </Link>
                ) : (
                  crumb.label
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}
