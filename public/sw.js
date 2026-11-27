/*
 * Service worker Mie claire — mode hors ligne tolérant pour le collecteur.
 * - Fichiers statiques Next (/_next/static) : cache d'abord (immuables)
 * - Pages de l'espace collecteur : réseau d'abord, repli sur le cache
 * - Tuiles OpenStreetMap déjà vues : cache d'abord (taille limitée)
 * - API : jamais mises en cache (les enlèvements hors ligne passent par la file IndexedDB)
 */
const VERSION = "v2";
const STATIC = `miette-static-${VERSION}`;
const PAGES = "miette-pages";
const TILES = "miette-tiles";
const OFFLINE_URL = "/hors-ligne";
const MAX_TILES = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((c) => c.addAll([OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("miette-static-") && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  // Déconnexion : on efface les pages en cache (données personnelles)
  if (event.data === "clear-pages") event.waitUntil(caches.delete(PAGES));
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request, { cacheName });
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok || res.type === "opaque") {
    const cache = await caches.open(cacheName);
    cache.put(request, res.clone());
    if (cacheName === TILES) trimCache(TILES, MAX_TILES);
  }
  return res;
}

/** Met en cache les scripts et styles Next référencés par une page (pour l'hydratation hors ligne) */
async function precacheAssets(html) {
  const urls = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  const cache = await caches.open(STATIC);
  await Promise.all(
    urls.map(async (u) => {
      if (await cache.match(u)) return;
      try {
        const r = await fetch(u);
        if (r.ok) await cache.put(u, r);
      } catch (_) {
        /* hors ligne : tant pis */
      }
    }),
  );
}

async function networkFirstPage(request) {
  try {
    const res = await fetch(request);
    if (res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
      const cache = await caches.open(PAGES);
      await cache.put(request.url, res.clone());
      res
        .clone()
        .text()
        .then(precacheAssets)
        .catch(() => {});
    }
    return res;
  } catch (err) {
    const cached = await caches.match(request.url, { cacheName: PAGES, ignoreVary: true });
    if (cached) return cached;
    if (request.mode === "navigate") {
      const offline = await caches.match(OFFLINE_URL, { cacheName: STATIC });
      if (offline) return offline;
    }
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.hostname === "tile.openstreetmap.org") {
    event.respondWith(cacheFirst(request, TILES));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request, STATIC));
    return;
  }
  // Requêtes RSC (navigation client Next) : réseau seulement ; en cas d'échec,
  // Next bascule sur une navigation complète servie depuis le cache.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/collecteur")) {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL, { cacheName: STATIC })) || Response.error()),
    );
  }
});
