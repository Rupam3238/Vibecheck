// Network first, saved copy when offline, so the page itself opens without internet.
const CACHE = "vibecheck-v1";
const SDK = "https://www.gstatic.com/firebasejs/11.6.1/firebase-";
const FILES = ["./", "style.css", "app.js", SDK + "app.js", SDK + "auth.js", SDK + "firestore.js"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || (url.origin !== location.origin && !url.href.startsWith(SDK))) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
