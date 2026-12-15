/* TENSA : service worker (hors de Claude uniquement).
   - Pages et fichiers de l'appli : « réseau d'abord » (les mises à jour arrivent seules),
     copie en cache utilisée si le réseau ne répond pas (salle sans réseau).
   - Polices Google : copie en cache réutilisée, mise à jour en arrière-plan.
   Pour forcer un nettoyage complet du cache, change VERSION. */
const VERSION = "tensa-1797323138-821c";
const CORE = ["./", "./index.html", "./manifest.json", "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png"];
const NET_TIMEOUT = 4000;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== VERSION + "-fonts").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function networkFirst(req) {
  return caches.open(VERSION).then(cache => {
    const net = fetch(req, { cache: "no-store" }).then(res => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    });
    const fallback = () => cache.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === "navigate" ? cache.match("./index.html").then(h => h || cache.match("./")) : undefined));
    return new Promise(resolve => {
      let done = false;
      const timer = setTimeout(() => { fallback().then(hit => { if (hit && !done) { done = true; resolve(hit); } }); }, NET_TIMEOUT);
      net.then(res => { if (!done) { done = true; clearTimeout(timer); resolve(res); } })
         .catch(() => fallback().then(hit => { if (!done) { done = true; clearTimeout(timer); resolve(hit || Response.error()); } }));
    });
  });
}

function fontCache(req) {
  return caches.open(VERSION + "-fonts").then(cache => cache.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit || Response.error());
    return hit || net;
  }));
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") { e.respondWith(fontCache(req)); return; }
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
});
