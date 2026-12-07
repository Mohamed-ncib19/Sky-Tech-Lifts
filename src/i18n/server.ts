import { cookies } from "next/headers";
import { LOCALE_COOKIE, THEME_COOKIE, normalizeLocale, normalizeThemeMode, type Locale, type ThemeMode } from "./types";
import { translate, type TranslationKey } from "./dictionaries";

export async function getLocale(): Promise<Locale> {
  try {
    const store = await cookies();
    return normalizeLocale(store.get(LOCALE_COOKIE)?.value);
  } catch {
    return "en";
  }
}

export async function getThemeMode(): Promise<ThemeMode> {
  try {
    const store = await cookies();
    return normalizeThemeMode(store.get(THEME_COOKIE)?.value);
  } catch {
    return "dark";
  }
}

export async function getTranslator() {
  const locale = await getLocale();
  return {
    locale,
    t: (key: TranslationKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
  };
}
