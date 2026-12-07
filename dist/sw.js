const CACHE_NAME = 'business-tracker-v2';
const APP_SHELL = [
    '/',
    '/manifest.webmanifest',
    '/icon.svg',
    '/icon-192.png',
    '/icon-512.png',
    '/icon-180.png'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then(response => caches.open(CACHE_NAME)
                    .then(cache => cache.put(request, response.clone()))
                    .then(() => response))
                .catch(async () => (await caches.match(request)) || await caches.match('/'))
        );
        return;
    }

    if (['script', 'style', 'image', 'font'].includes(request.destination)) {
        event.respondWith(
            caches.match(request).then(cached => {
                const fresh = fetch(request).then(response => {
                    if (response.ok) {
                        return caches.open(CACHE_NAME)
                            .then(cache => cache.put(request, response.clone()))
                            .then(() => response);
                    }
                    return response;
                }).catch(error => {
                    if (cached) return cached;
                    throw error;
                });
                return cached || fresh;
            })
        );
    }
});
