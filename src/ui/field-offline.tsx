"use client";

import { useEffect } from "react";
import { useOffline } from "next/offline";
import { usePreferences } from "@/i18n/client";
import { Banner } from "./ds";

// The technician area works with a weak signal: the service worker keeps the
// pages already opened, and a form sent without network waits and is sent
// when the connection returns (experimental.useOffline). This banner says so
// while the phone is offline.
export function FieldOffline() {
  const offline = useOffline();
  const { t } = usePreferences();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Only a production build: the development server rebuilds its files under
    // the same names, and kept copies of them would break the pages.
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      return;
    }
    void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((registration) => registration.unregister()));
    void caches?.keys().then((keys) => keys.filter((key) => key.startsWith("field-")).forEach((key) => caches.delete(key)));
  }, []);
  return offline ? <Banner status="warning" title={t("offline.title")} description={t("offline.desc")} /> : null;
}

// On the sign-in page nobody is signed in: the pages kept for the last
// technician and their unsent drafts are forgotten on this phone.
export function ForgetFieldCopies() {
  useEffect(() => {
    navigator.serviceWorker?.controller?.postMessage("forget");
    for (const key of Object.keys(localStorage)) if (key.startsWith("draft:")) localStorage.removeItem(key);
  }, []);
  return null;
}

// Keeps what is typed in a form on the phone until it is sent, so a page
// closed or reloaded without network loses nothing. On the next opening,
// fields the server has empty are filled back from the phone.
export function useDraftKeeper(key: string, form: React.RefObject<HTMLFormElement | null>, sent: boolean) {
  const storageKey = `draft:${key}`;
  useEffect(() => {
    const element = form.current;
    if (!element) return;
    try {
      const kept = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Record<string, string> | null;
      if (kept) {
        for (const [name, value] of Object.entries(kept)) {
          const field = element.elements.namedItem(name);
          if ((field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) && !field.value) field.value = value;
        }
      }
    } catch {
      localStorage.removeItem(storageKey);
    }
    const keep = () => {
      const values: Record<string, string> = {};
      for (const field of Array.from(element.elements)) {
        if ((field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && field.type === "text")) && field.name && field.value) values[field.name] = field.value;
      }
      localStorage.setItem(storageKey, JSON.stringify(values));
    };
    element.addEventListener("input", keep);
    return () => element.removeEventListener("input", keep);
  }, [form, storageKey]);
  useEffect(() => {
    if (sent) localStorage.removeItem(storageKey);
  }, [sent, storageKey]);
}
