import type { ReactNode } from "react";
import { APP_NAME } from "./app-name";

// Frame of the sign-in and password screens.
export function AuthFrame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(18rem,2fr)_3fr]">
      <aside className="hidden flex-col justify-between bg-navy px-10 py-10 text-white md:flex">
        <p className="text-lg font-semibold">{APP_NAME}</p>
        <p className="max-w-xs text-2xl font-semibold leading-snug">
          Projects, installations and maintenance in one place.
        </p>
        <p className="text-sm text-white/60">Access is by personal account only.</p>
      </aside>
      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <p className="text-base font-semibold text-brand md:hidden">{APP_NAME}</p>
          <h1 className="mt-1 text-2xl text-graphite">{title}</h1>
          {intro ? <p className="mt-2 text-steel-600">{intro}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
      </section>
    </main>
  );
}
