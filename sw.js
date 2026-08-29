// Версия кэша: меняйте это значение при каждом релизе,
// чтобы service worker сбросил старый кэш и подтянул свежие файлы.
const CACHE_VERSION = 'pvz-meme-v1';

const CACHE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './style.css',
  './main.js'
];

// Кэшируем базовый набор файлов при установке.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(CACHE_FILES))
      .then(() => self.skipWaiting())
  );
});

// Удаляем устаревшие версии кэша при активации.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Offline-first: сначала кэш, при отсутствии — сеть,
// а если и сети нет — отдаём закэшированный index.html как fallback.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request).catch(() => caches.match('./index.html'));
    })
  );
});
