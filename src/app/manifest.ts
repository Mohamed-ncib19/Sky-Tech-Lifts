import type { MetadataRoute } from "next";

// The technician app can be added to a phone's home screen: it opens on
// today's work, full screen, with the company's icon (docs: PWA guide).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sky Tech Lifts",
    short_name: "Sky Tech",
    description: "Visits, tasks and reports of Sky Tech Lifts technicians.",
    id: "/field",
    start_url: "/field",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F4F6F9",
    theme_color: "#0B2545",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
