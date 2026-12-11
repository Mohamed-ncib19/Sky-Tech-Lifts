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
    return "system";
  }
}

// A page title in the reader's language, for `generateMetadata`:
//   export const generateMetadata = pageTitle("nav.projects");
export function pageTitle(key: TranslationKey) {
  return async () => {
    const { t } = await getTranslator();
    return { title: t(key) };
  };
}

export async function getTranslator() {
  const locale = await getLocale();
  return {
    locale,
    t: (key: TranslationKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
  };
}

// One message in the reader's language, for the result of a server action.
export async function say(key: TranslationKey, vars?: Record<string, string | number>) {
  const { t } = await getTranslator();
  return t(key, vars);
}
