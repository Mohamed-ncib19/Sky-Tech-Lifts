import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import { getLocale, getThemeMode } from "@/i18n/server";
import { APP_NAME } from "@/ui/app-name";
import "./globals.css";
import { Providers } from "./providers";

// IBM Plex Sans: a typeface drawn for engineering and technical documentation.
// The theme reads it through the --font-plex variable; its condensed width,
// for titles, references and figures, through --font-plex-condensed.
const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const plexCondensed = IBM_Plex_Sans_Condensed({ variable: "--font-plex-condensed", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "Projects, installation, and maintenance for an elevator company.",
  // Added to a phone's home screen, the application opens full screen with its icon.
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B2545" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [locale, themeMode] = await Promise.all([getLocale(), getThemeMode()]);
  return (
    <html
      lang={locale}
      data-theme={themeMode === "system" ? undefined : themeMode}
      className={`${plex.variable} ${plexCondensed.variable}`}>
      {/* Browser extensions add their own attributes to <body> before React
          starts (for example cz-shortcut-listen). Differences on this one
          element are expected and are not reported; its children still are. */}
      <body suppressHydrationWarning>
        <Providers initialLocale={locale} initialTheme={themeMode}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
