export type Locale = "en" | "fr";
export type ThemeMode = "light" | "dark" | "system";

export const LOCALE_COOKIE = "elev_lang";
export const THEME_COOKIE = "elev_theme";

export function normalizeLocale(value: string | undefined | null): Locale {
  return value === "fr" ? "fr" : "en";
}

export function normalizeThemeMode(value: string | undefined | null): ThemeMode {
  if (value === "dark" || value === "system" || value === "light") return value;
  // No choice yet: follow the device, so a first visit matches the system setting.
  return "system";
}
