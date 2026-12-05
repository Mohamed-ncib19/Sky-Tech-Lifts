import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { APP_NAME } from "@/ui/app-name";
import "./globals.css";
import { Providers } from "./providers";

// IBM Plex Sans: a typeface drawn for engineering and technical documentation.
// The theme reads it through the --font-plex variable.
const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "Projects, installation, and maintenance for an elevator company.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={plex.variable}>
      {/* Browser extensions add their own attributes to <body> before React
          starts (for example cz-shortcut-listen). Differences on this one
          element are expected and are not reported; its children still are. */}
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
