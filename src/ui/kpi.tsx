import Link from "next/link";
import type { ReactNode } from "react";

// One figure with its label. The value always comes from a service, never from
// the page. `note` adds context (for example how many are delayed).
export function KpiCard({
  label,
  value,
  note,
  tone = "plain",
  href,
}: {
  label: string;
  value: number | string;
  note?: string;
  tone?: "plain" | "alert";
  href?: string;
}) {
  const body: ReactNode = (
    <>
      <p className="text-sm text-steel-600">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
      {note ? <p className={`mt-1 text-sm ${tone === "alert" ? "font-medium text-stop" : "text-steel-600"}`}>{note}</p> : null}
    </>
  );
  return (
    <div role="group" aria-label={label} className="panel">
      {href ? (
        <Link href={href} className="block rounded-lg px-4 py-4 hover:bg-steel-50">
          {body}
        </Link>
      ) : (
        <div className="px-4 py-4">{body}</div>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel px-5 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {children ? <div className="mt-1 text-steel-600">{children}</div> : null}
    </div>
  );
}
