"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// A navigation entry of the sidebar (wide screens) or the bottom tabs (phones).
export function NavLink({
  href,
  exact,
  children,
  layout,
}: {
  href: string;
  exact?: boolean;
  children: React.ReactNode;
  layout: "rail" | "tab";
}) {
  const pathname = usePathname();
  const current = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const className =
    layout === "rail"
      ? `block rounded-md px-3 py-2 text-sm ${current ? "bg-navy-light font-semibold text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`
      : `flex min-h-14 flex-1 items-center justify-center border-t-2 px-1 text-center text-sm ${current ? "border-brand-light font-semibold text-white" : "border-transparent text-white/75"}`;
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}
