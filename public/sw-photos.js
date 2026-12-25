// Service Worker Cache-First pour les photos publiques Supabase Storage.
// Les noms de fichiers étant uniques (timestamp + random), une photo déjà
// téléchargée est servie depuis le disque local (0 octet d'egress Supabase).
const CACHE_NAME = "sefimap-photos-v1";
const TARGET_PREFIX = "/storage/v1/object/public/photos-participants/";

self.addEventListener("install", () => {
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k.startsWith("sefimap-photos-") && k !== CACHE_NAME)
                        .map((k) => caches.delete(k))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    let url;
    try {
        url = new URL(req.url);
    } catch {
        return;
    }
    if (!url.hostname.endsWith(".supabase.co") || !url.pathname.startsWith(TARGET_PREFIX)) {
        return;
    }

    // Clé distincte par mode (cors vs no-cors) afin d'éviter un canvas tainted dans html2canvas
    const cacheKey = new Request(`${url.origin}${url.pathname}?__m=${req.mode}`);

    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const cached = await cache.match(cacheKey);
            if (cached) return cached;
            const res = await fetch(req);
            if (res && (res.ok || res.type === "opaque")) {
                cache.put(cacheKey, res.clone()).catch(() => {});
            }
            return res;
        })
    );
});
