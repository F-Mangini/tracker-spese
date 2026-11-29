const RELEASE_ID = "v2026.11.29";
const CACHE_PREFIX = `wmm-${RELEASE_ID}-`;
const STATIC_CACHE = `${CACHE_PREFIX}static-v1`;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./service-worker.js",
  "./css/base.css",
  "./css/layout.css",
  "./css/filters.css",
  "./css/timeline.css",
  "./css/modal.css",
  "./css/stats.css",
  "./css/settings.css",
  "./css/utilities.css",
  "./vendor/chart.umd.min.js",
  "./icons/stable/apple-touch-icon.png",
  "./icons/stable/favicon-16.png",
  "./icons/stable/favicon-32.png",
  "./icons/stable/icon-192.png",
  "./icons/stable/icon-512.png",
  "./icons/stable/maskable-192.png",
  "./icons/stable/maskable-512.png",
  "./js/core/config.js",
  "./js/core/app-refresh.js",
  "./js/core/app-state.js",
  "./js/core/app-wiring-modal.js",
  "./js/core/app-wiring.js",
  "./js/core/app.js",
  "./js/data/csv-codec.js",
  "./js/data/expense-store.js",
  "./js/data/schema-normalizer.js",
  "./js/data/storage.js",
  "./js/domain/categories.js",
  "./js/domain/expense-actions.js",
  "./js/domain/expense-query.js",
  "./js/domain/filters.js",
  "./js/domain/parser.js",
  "./js/domain/stats.js",
  "./js/filters/filter-controller.js",
  "./js/filters/filter-view.js",
  "./js/filters/quick-filter-controller.js",
  "./js/input/expense-input-controller.js",
  "./js/input/expense-submit-controller.js",
  "./js/input/input-bar-controller.js",
  "./js/modal/modal-controller.js",
  "./js/modal/modal-form-controller.js",
  "./js/modal/modal-interactions.js",
  "./js/modal/modal-mobile-controller.js",
  "./js/modal/modal-view.js",
  "./js/navigation/history-controller.js",
  "./js/navigation/navigation-controller.js",
  "./js/navigation/ui-stack-controller.js",
  "./js/navigation/ui-stack-effects.js",
  "./js/navigation/ui-stack.js",
  "./js/settings/export-modal-controller.js",
  "./js/settings/release-modal-controller.js",
  "./js/settings/settings-actions.js",
  "./js/settings/settings-controller.js",
  "./js/settings/settings-view.js",
  "./js/stats/stats-charts.js",
  "./js/stats/stats-controller.js",
  "./js/stats/stats-view.js",
  "./js/timeline/timeline-controller.js",
  "./js/timeline/timeline-selection-controller.js",
  "./js/timeline/timeline-view.js",
  "./js/ui/confirm-controller.js",
  "./js/ui/confirm-dialog.js",
  "./js/ui/download-controller.js",
  "./js/ui/header-title-controller.js",
  "./js/ui/theme-controller.js",
  "./js/ui/toast-controller.js",
  "./js/ui/ui-utils.js"
];

function isReleaseRequest(request) {
  const url = new URL(request.url);

  return (
    request.method === "GET" &&
    url.origin === self.location.origin &&
    url.href.startsWith(self.registration.scope)
  );
}

async function readFromCacheFirst(request) {
  const cachedResponse = await caches.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  const networkResponse = await fetch(request);

  if (networkResponse.ok) {
    const cache = await caches.open(STATIC_CACHE);
    await cache.put(request, networkResponse.clone());
  }

  return networkResponse;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => (
              cacheName.startsWith(CACHE_PREFIX) &&
              cacheName !== STATIC_CACHE
            ))
            .map((cacheName) => caches.delete(cacheName))
        )
      ),
      self.clients.claim()
    ])
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (!isReleaseRequest(request)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      caches.match("./index.html").then((cachedIndex) => (
        cachedIndex || fetch(request)
      ))
    );
    return;
  }

  event.respondWith(readFromCacheFirst(request));
});
