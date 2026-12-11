"use strict";

/* Service worker — Meteo · Avengers Edition (PWA)
 * Strategia:
 *  - App shell (HTML/CSS/JS/manifest/icone): precache + stale-while-revalidate
 *  - Navigazioni: network-first, fallback sulla index in cache (offline)
 *  - API meteo (Open-Meteo, BigDataCloud): network-first, fallback cache
 * Per rilasciare aggiornamenti dell'app: incrementa la versione qui sotto.
 */
const APP_CACHE = "meteo-avengers-app-v2";
const API_CACHE = "meteo-avengers-api-v1";

const APP_SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = [APP_CACHE, API_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !keep.includes(key)).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(APP_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(
      networkFirst(request, APP_CACHE).catch(async () => {
        const cache = await caches.open(APP_CACHE);
        return (await cache.match("index.html")) || Response.error();
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) {
    // Chiamate API verso Open-Meteo / BigDataCloud
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }

  // Asset same-origin dell'app shell
  event.respondWith(staleWhileRevalidate(request));
});
