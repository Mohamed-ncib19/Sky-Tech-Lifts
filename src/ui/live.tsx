"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { useToast } from "@astryxdesign/core/Toast";
import { screenShows } from "@/domain/live-scope";

// Keeps the open screen up to date without a reload (docs/DECISIONS.md D-017).
// One connection to /api/live: when something is saved anywhere, the page
// re-reads its data from the server; what the person is typing stays as it is.
// A new notification also shows as a short message with a link.
export function LiveUpdates() {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<"connecting" | "live" | "offline">("connecting");
  // The latest router and toast, without reconnecting when they change.
  const tools = useRef({ router, toast });
  useEffect(() => {
    tools.current = { router, toast };
  });

  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let missed = false;
    let wasDown = false;

    // Several changes in a row cost one re-read. A hidden tab waits until it is looked at.
    const refresh = () => {
      if (document.visibilityState !== "visible") {
        missed = true;
        return;
      }
      clearTimeout(timer);
      // Open screens do not all ask at the same instant: each waits a little, by a different amount.
      timer = setTimeout(() => tools.current.router.refresh(), 250 + Math.random() * 400);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && missed) {
        missed = false;
        refresh();
      }
    };

    source = new EventSource("/api/live");
    source.addEventListener("ready", () => {
      setState("live");
      // Whatever happened while disconnected is caught up now.
      if (wasDown) refresh();
      wasDown = false;
    });
    // Only a change that can appear on this screen makes it re-read (src/domain/live-scope.ts).
    source.addEventListener("changed", (message) => {
      const { entity } = JSON.parse((message as MessageEvent<string>).data) as { entity: string };
      if (screenShows(window.location.pathname, entity)) refresh();
    });
    source.addEventListener("notified", (message) => {
      const { title, linkPath } = JSON.parse((message as MessageEvent<string>).data) as { title: string; linkPath: string | null };
      tools.current.toast({
        body: title,
        uniqueID: `notified:${title}`,
        autoHideDuration: 8000,
        endContent: linkPath ? <Button label="Open" variant="secondary" size="sm" href={linkPath} /> : undefined,
      });
      refresh();
    });
    source.onerror = () => {
      wasDown = true;
      // CLOSED means the server refused (signed out): the browser will not retry.
      setState("offline");
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      source?.close();
    };
  }, []);

  return state === "live" ? (
    <StatusDot variant="success" label="Live" tooltip="This screen updates by itself when something changes." />
  ) : (
    <StatusDot
      variant={state === "offline" ? "warning" : "neutral"}
      label={state === "offline" ? "Reconnecting" : "Connecting"}
      tooltip="Live updates are paused. The screen catches up as soon as the connection is back."
      isPulsing
    />
  );
}
