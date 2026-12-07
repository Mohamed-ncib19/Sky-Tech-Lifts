"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { LOCALE_COOKIE, THEME_COOKIE, type Locale, type ThemeMode } from "./types";
import { translate, type TranslationKey } from "./dictionaries";

type PreferencesContextValue = {
  locale: Locale;
  themeMode: ThemeMode;
  setLocale: (next: Locale) => void;
  setThemeMode: (next: ThemeMode) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
};

const PreferencesContext = createContext<PreferencesContextValue>({
  locale: "en",
  themeMode: "light",
  setLocale: () => {},
  setThemeMode: () => {},
  t: (key, vars) => translate("en", key, vars),
});

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
}

export function PreferencesProvider({
  locale,
  themeMode,
  onLocaleChange,
  onThemeModeChange,
  children,
}: {
  locale: Locale;
  themeMode: ThemeMode;
  onLocaleChange: (next: Locale) => void;
  onThemeModeChange: (next: ThemeMode) => void;
  children: ReactNode;
}) {
  const router = useRouter();

  const setLocale = useCallback(
    (next: Locale) => {
      writeCookie(LOCALE_COOKIE, next);
      document.documentElement.lang = next;
      onLocaleChange(next);
      router.refresh();
    },
    [onLocaleChange, router],
  );

  const setThemeMode = useCallback(
    (next: ThemeMode) => {
      writeCookie(THEME_COOKIE, next);
      if (next === "system") {
        document.documentElement.removeAttribute("data-theme");
      } else {
        document.documentElement.setAttribute("data-theme", next);
      }
      onThemeModeChange(next);
      router.refresh();
    },
    [onThemeModeChange, router],
  );

  const t = useCallback((key: TranslationKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);

  const value = useMemo(
    () => ({ locale, themeMode, setLocale, setThemeMode, t }),
    [locale, themeMode, setLocale, setThemeMode, t],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
