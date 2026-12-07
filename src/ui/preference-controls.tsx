"use client";

import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack } from "@astryxdesign/core/Stack";
import { usePreferences } from "@/i18n/client";
import type { Locale, ThemeMode } from "@/i18n/types";
import { ICONS } from "./icons";

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = usePreferences();

  if (compact) {
    return (
      <DropdownMenu
        button={{
          label: `${t("topbar.language")}: ${locale.toUpperCase()}`,
          variant: "ghost",
          size: "sm",
          icon: <Icon icon={ICONS.language} />,
          children: locale.toUpperCase(),
        }}
        alignment="end"
        items={[
          {
            id: "en",
            label: "English (EN)",
            endContent: locale === "en" ? <Icon icon={ICONS.done} size="sm" color="accent" /> : undefined,
            onClick: () => setLocale("en"),
          },
          {
            id: "fr",
            label: "Français (FR)",
            endContent: locale === "fr" ? <Icon icon={ICONS.done} size="sm" color="accent" /> : undefined,
            onClick: () => setLocale("fr"),
          },
        ]}
      />
    );
  }

  return (
    <SegmentedControl
      label={t("topbar.language")}
      value={locale}
      onChange={(val) => setLocale(val as Locale)}
      size="sm">
      <SegmentedControlItem value="en" label="EN" />
      <SegmentedControlItem value="fr" label="FR" />
    </SegmentedControl>
  );
}

export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { themeMode, setThemeMode, t } = usePreferences();
  const icon = themeMode === "dark" ? ICONS.moon : themeMode === "system" ? ICONS.system : ICONS.sun;
  const nextMode: ThemeMode = themeMode === "light" ? "dark" : themeMode === "dark" ? "system" : "light";

  if (compact) {
    return (
      <DropdownMenu
        button={{
          label: `${t("topbar.theme")}: ${t(`topbar.theme.${themeMode}`)}`,
          variant: "ghost",
          size: "sm",
          isIconOnly: true,
          icon: <Icon icon={icon} />,
        }}
        alignment="end"
        items={[
          {
            id: "light",
            label: t("topbar.theme.light"),
            icon: <Icon icon={ICONS.sun} size="sm" />,
            endContent: themeMode === "light" ? <Icon icon={ICONS.done} size="sm" color="accent" /> : undefined,
            onClick: () => setThemeMode("light"),
          },
          {
            id: "dark",
            label: t("topbar.theme.dark"),
            icon: <Icon icon={ICONS.moon} size="sm" />,
            endContent: themeMode === "dark" ? <Icon icon={ICONS.done} size="sm" color="accent" /> : undefined,
            onClick: () => setThemeMode("dark"),
          },
          {
            id: "system",
            label: t("topbar.theme.system"),
            icon: <Icon icon={ICONS.system} size="sm" />,
            endContent: themeMode === "system" ? <Icon icon={ICONS.done} size="sm" color="accent" /> : undefined,
            onClick: () => setThemeMode("system"),
          },
        ]}
      />
    );
  }

  return (
    <IconButton
      label={`${t("topbar.theme")}: ${t(`topbar.theme.${themeMode}`)}`}
      tooltip={`${t("topbar.theme")}: ${t(`topbar.theme.${themeMode}`)}`}
      variant="ghost"
      size="sm"
      icon={<Icon icon={icon} />}
      onClick={() => setThemeMode(nextMode)}
    />
  );
}

export function PreferenceControls({ compact = true }: { compact?: boolean }) {
  return (
    <HStack gap={1} vAlign="center">
      <LanguageSwitch compact={compact} />
      <ThemeSwitch compact />
    </HStack>
  );
}
