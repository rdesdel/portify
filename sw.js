// sw.js - Portify Service Worker for Offline App Caching

// ---- DEV MODE: skip all caching on localhost ----
if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
    self.addEventListener('install', () => self.skipWaiting());
    self.addEventListener('activate', (e) => {
        e.waitUntil(
            caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
            .then(() => self.clients.claim())
        );
    });
    // No fetch handler — pass everything through to the network
} else {
const CACHE_NAME = 'portify-app-cache-v14';
const IMAGE_CACHE_NAME = 'portify-images-cache-v5';
const API_CACHE_NAME = 'portify-api-cache-v5';

// Static Shell Assets & Core HTML Views to Pre-cache
// Paths are relative to root (no /Portify/ prefix — works on live domain)
const PRECACHE_ASSETS = [
    '/',
    '/events',
    '/upload',
    '/portfolio',
    '/profile',
    '/login',
    '/register',
    '/admin/dashboard',
    '/admin/users',
    '/admin/certificates',
    '/admin/events',
    '/admin/attendance',
    '/admin/settings',
    '/auth/login',
    '/auth/admin-login',
    '/auth/organizer-login',
    '/organizer/dashboard',
    '/organizer/events',
    '/organizer/attendance',
    '/organizer/settings',
    // Favicons & manifest (needed for splash/logo offline)
    '/favicon.svg',
    '/favicon.png',
    '/favicon.ico',
    '/manifest.json',
    // Views direct paths
    '/views/landing.html',
    '/views/portfolio.html',
    '/views/events.html',
    '/views/profile.html',
    '/views/upload.html',
    '/views/auth/login.html',
    '/views/auth/admin-login.html',
    '/views/auth/organizer-login.html',
    '/views/auth/register.html',
    '/views/admin/dashboard.html',
    '/views/organizer/dashboard.html',
    // CSS
    '/assets/css/navbar.css',
    '/assets/css/admin-bottom-nav.css',
    '/assets/css/admin-attendance.css',
    '/assets/css/admin-dashboard.css',
    '/assets/css/admin-users.css',
    '/assets/css/admin-certificates.css',
    '/assets/css/admin-events.css',
    '/assets/css/admin-theme-bar.css',
    '/assets/css/admin-toast.css',
    '/assets/css/landing.css',
    '/assets/css/auth.css',
    '/assets/css/portfolio.css',
    '/assets/css/events.css',
    '/assets/css/profile.css',
    '/assets/css/upload.css',
    '/assets/css/swiper-bundle.min.css',
    '/assets/css/boxicons.min.css',
    '/assets/css/material-icons-outlined.css',
    '/assets/css/remixicon.css',
    // Icon Fonts
    '/assets/fonts/boxicons.woff2',
    '/assets/fonts/boxicons.woff',
    '/assets/fonts/boxicons.eot',
    '/assets/fonts/boxicons.ttf',
    '/assets/fonts/material-icons-outlined.woff2',
    '/assets/fonts/material-icons-outlined.otf',
    '/assets/fonts/remixicon.woff2',
    '/assets/fonts/remixicon.woff',
    '/assets/fonts/remixicon.eot',
    '/assets/fonts/remixicon.ttf',
    // JavaScript Core
    '/assets/js/api-config.js',
    '/assets/js/offline-auth.js',
    '/assets/js/offline-sync.js',
    '/assets/js/supabase.min.js',
    '/assets/js/supabase-config.js',
    '/assets/js/html5-qrcode.min.js',
    '/assets/js/sweetalert.min.js',
    '/assets/js/input-uppercase.js',
    '/assets/js/cookie-banner.js',
    '/assets/js/session.js',
    '/assets/js/landing.js',
    '/assets/js/events.js',
    '/assets/js/portfolio.js',
    '/assets/js/profile.js',
    '/assets/js/upload.js',
    '/assets/js/login.js',
    '/assets/js/register.js',
    '/assets/js/admin-auth.js',
    '/assets/js/admin-dashboard.js',
    '/assets/js/admin-attendance.js',
    '/assets/js/admin-users.js',
    '/assets/js/admin-certificates.js',
    '/assets/js/admin-login.js',
    '/assets/js/admin-organizers.js',
    '/assets/js/admin-theme-bar.js',
    '/assets/js/admin-toast.js',
    '/assets/js/organizer-auth.js',
    '/assets/js/organizer-attendance.js',
    '/assets/js/organizer-events.js',
    '/assets/js/organizer-dashboard.js',
    '/assets/js/organizer-login.js',
    '/assets/js/organizer-plan.js',
    // Third-party JS (vendored)
    '/assets/js/swiper-bundle.min.js',
    '/assets/js/scrollreveal.min.js',
    '/assets/js/qrcode.min.js',
    '/assets/js/apexcharts.min.js',
];

// Read-only APIs that can be cached for offline fallback (Network-first)
// All API calls now go through Supabase — no PHP endpoints to cache
const CACHEABLE_APIS = [];

// 1. Install Event: Cache Core App Shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            console.log('[SW] Pre-caching core app shell & views...');
            for (const asset of PRECACHE_ASSETS) {
                try {
                    await cache.add(asset);
                } catch (err) {
                    console.warn('[SW] Precache item skipped:', asset, err.message);
                }
            }
        })
    );
    self.skipWaiting();
});

// 2. Activate Event: Clean up outdated caches
self.addEventListener('activate', (event) => {
    const validCaches = [CACHE_NAME, IMAGE_CACHE_NAME, API_CACHE_NAME];
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (!validCaches.includes(key)) {
                        console.log('[SW] Deleting old cache:', key);
                        return caches.delete(key);
                    }
                })
            );
        })
    );
    self.clients.claim();
});

// 3. Fetch Strategy
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Bypass non-GET requests
    if (request.method !== 'GET') return;

    // A. Handle API Requests
    if (url.pathname.includes('/api/')) {
        const isCacheableApi = CACHEABLE_APIS.some(apiPath => url.pathname.includes(apiPath));
        if (!isCacheableApi) return;

        event.respondWith(
            (async () => {
                try {
                    const netRes = await fetch(request);
                    if (netRes && netRes.status === 200) {
                        const apiCache = await caches.open(API_CACHE_NAME);
                        apiCache.put(request, netRes.clone());
                    }
                    return netRes;
                } catch (err) {
                    const cachedApi = await caches.match(request, { ignoreSearch: true });
                    if (cachedApi) return cachedApi;
                    throw err;
                }
            })()
        );
        return;
    }

    // B. Images & uploads — Cache-first
    if (url.pathname.includes('/uploads/') || request.destination === 'image') {
        event.respondWith(
            (async () => {
                const cachedImg = await caches.match(request, { ignoreSearch: true });
                if (cachedImg) return cachedImg;
                try {
                    const netRes = await fetch(request);
                    if (netRes && netRes.status === 200) {
                        const imgCache = await caches.open(IMAGE_CACHE_NAME);
                        imgCache.put(request, netRes.clone());
                    }
                    return netRes;
                } catch (e) {
                    throw e;
                }
            })()
        );
        return;
    }

    // C. App Shell — Network-first, Cache fallback
    event.respondWith(
        (async () => {
            try {
                const networkResponse = await fetch(request);
                if (networkResponse && networkResponse.status === 200) {
                    const cache = await caches.open(CACHE_NAME);
                    cache.put(request, networkResponse.clone());
                }
                return networkResponse;
            } catch (networkError) {
                // ignoreSearch: true so ?v=x versioned URLs match bare-path cache entries
                const cachedResponse = await caches.match(request, { ignoreSearch: true });
                if (cachedResponse) return cachedResponse;

                // Navigation fallback
                if (request.mode === 'navigate' || request.destination === 'document') {
                    if (url.pathname.includes('/admin')) {
                        return await caches.match('/admin/dashboard', { ignoreSearch: true })
                            || await caches.match('/views/admin/dashboard.html', { ignoreSearch: true });
                    }
                    if (url.pathname.includes('/organizer')) {
                        return await caches.match('/organizer/dashboard', { ignoreSearch: true })
                            || await caches.match('/views/organizer/dashboard.html', { ignoreSearch: true });
                    }
                    return await caches.match('/', { ignoreSearch: true })
                        || await caches.match('/views/landing.html', { ignoreSearch: true });
                }
                throw networkError;
            }
        })()
    );
});
} // end else (non-localhost)
