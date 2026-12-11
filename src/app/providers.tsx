"use client";

import Link from "next/link";
import { useState, type ComponentProps, type ReactNode } from "react";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import frFR from "@astryxdesign/core/locales/fr-FR.generated.js";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themes } from "@/astryx-themes";
import { PreferencesProvider } from "@/i18n/client";
import type { Locale, ThemeMode } from "@/i18n/types";

// Design-system wiring for the whole application: the built theme, dark/light
// mode, English/French internationalization, and Next.js client-side navigation.
// A link to a file (an upload, an export) is not a page: fetching it ahead of
// the click would read the whole file for nothing.
const isFile = (href: unknown) => typeof href === "string" && (href.startsWith("/api/") || href.includes("/reports/export/"));

function AppLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={isFile(props.href) ? false : props.prefetch} />;
}

export function Providers({
  initialLocale = "en",
  initialTheme = "system",
  children,
}: {
  initialLocale?: Locale;
  initialTheme?: ThemeMode;
  children: ReactNode;
}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialTheme);

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={themeMode}>
      <InternationalizationProvider locale={locale === "fr" ? "fr-FR" : "en"} messages={{ "fr-FR": frFR }}>
        <PreferencesProvider locale={locale} themeMode={themeMode} onLocaleChange={setLocale} onThemeModeChange={setThemeMode}>
          <LinkProvider component={AppLink}>{children}</LinkProvider>
        </PreferencesProvider>
      </InternationalizationProvider>
    </Theme>
  );
}

// The navigation rail is the theme's dark side: deep slate navy ground, light text.
export function NavyRail({ children }: { children: ReactNode }) {
  return (
    <Theme theme={themes[defaultThemeSlug]} mode="dark">
      {children}
    </Theme>
  );
}
