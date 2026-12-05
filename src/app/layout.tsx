import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { APP_NAME } from "@/ui/app-name";
import "./globals.css";

// IBM Plex Sans: a typeface drawn for engineering and technical documentation.
const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "Projects, installation, and maintenance for an elevator company.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plex.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
