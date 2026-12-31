// Network first, saved copy when offline, so the page itself opens without internet.
const CACHE = "vibecheck-v6";
const SDK = "https://www.gstatic.com/firebasejs/11.6.1/firebase-";
const FILES = [
  "./",
  "index.html",
  "style.css",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "app.js",
  "auth.js",
  "data.js",
  "ui.js",
  "extras.js",
  "backup.js",
  SDK + "app.js",
  SDK + "auth.js",
  SDK + "firestore.js"
];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("vibecheck-") && key !== CACHE).map((key) => caches.delete(key))
  )).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || (url.origin !== location.origin && !url.href.startsWith(SDK))) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
