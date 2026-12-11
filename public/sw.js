// The service worker of the technician app (/field). It lets a technician
// open again, without network, the screens they already opened: inside a
// building or a shaft the signal often drops. Rules:
//  - pages under /field: the network first; the copy of the last answer when
//    there is no network; a short "no connection" page otherwise;
//  - the application's own files (/_next/static, /icons): the network first,
//    the copy kept when there is no network. Never the copy first: a copy of
//    an older build mixed with the files of a newer one breaks every page;
//  - everything else (administration, portal, files, sign-in): never kept.
// The sign-in page asks this worker to forget what it kept (message "forget").
// v2: the copies of v1, which could be older than the running build, are dropped.
const VERSION = "v2";
const PAGES = `field-pages-${VERSION}`;
const STATIC = `field-static-${VERSION}`;
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((cache) => cache.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("field-") && key !== PAGES && key !== STATIC).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "forget") event.waitUntil(caches.delete(PAGES));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      fetch(request)
        .then((answer) => {
          if (answer.ok) caches.open(STATIC).then((cache) => cache.put(request, answer.clone()));
          return answer;
        })
        .catch(async () => (await caches.match(request, { cacheName: STATIC })) || Response.error()),
    );
    return;
  }

  // Whole pages of the technician area (a reload or a link opened from outside).
  if (request.mode === "navigate" && url.pathname.startsWith("/field")) {
    event.respondWith(
      fetch(request)
        .then((answer) => {
          // Only real pages are kept, never a redirect to the sign-in page.
          if (answer.ok && !answer.redirected) caches.open(PAGES).then((cache) => cache.put(request, answer.clone()));
          return answer;
        })
        .catch(async () => (await caches.match(request, { cacheName: PAGES })) || (await caches.match(OFFLINE))),
    );
  }
});
