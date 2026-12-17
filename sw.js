// Increment cache version whenever files change so old caches are cleared
const CACHE_NAME = "smartcanteen-v3";

// All local files required for offline use
const FILES_TO_CACHE = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json",
    "./icon192.png",
    "./icon512.png",
    "./images/burger.svg",
    "./images/pizza.svg",
    "./images/sandwich.svg",
    "./images/noodles.svg",
    "./images/coffee.svg",
    "./images/juice.svg"
];

// Install Service Worker and cache core assets
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(FILES_TO_CACHE))
            .then(() => self.skipWaiting())
    );
});

// Activate Service Worker and remove outdated caches
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Serve cached files first, falling back to network when online
self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") {
        return;
    }

    event.respondWith(
        caches.match(event.request)
            .then(response => response || fetch(event.request))
    );
});
