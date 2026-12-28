/* VitaFacile — service worker (PWA offline) */
var CACHE = "vitafacile-v19";
var ASSETS = [
  "./", "index.html", "styles.css", "manifest.webmanifest",
  "icons/icon-32.png", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js",
  "js/util.js", "js/ui.js", "js/charts.js", "js/crypto.js", "js/attachments.js", "js/files.js", "js/seed.js", "js/store.js", "js/security.js", "js/cloud-config.js", "js/cloud-sync.js", "js/sync.js",
  "js/calc.js", "js/deadlines.js", "js/views-base.js", "js/views-dash.js", "js/views-work.js",
  "js/views-casa.js", "js/views-finanze.js", "js/views-salute.js", "js/views-famiglia.js",
  "js/views-acquisti.js", "js/views-calendario.js", "js/ai.js", "js/tour.js", "js/app.js",
  "garage/index.html", "garage/styles.css", "garage/app.js", "garage/manifest.webmanifest",
  "garage/assets/fiat-bravo-grigia.jpg", "garage/icons/icon-192.png", "garage/icons/icon-512.png"
];

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(ASSETS.map(function (url) {
        return cache.add(new Request(url, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf("vitafacile-") === 0; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (ev) {
  var req = ev.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    ev.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("index.html"); });
      })
    );
    return;
  }
  /* Rete prima, cache come riserva offline: evita di mescolare HTML nuovo e JS
     vecchio dopo un aggiornamento dell'app. */
  ev.respondWith(
    fetch(req, { cache: "no-cache" }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || undefined; });
    })
  );
});
