// Die App liegt komplett auf dem Gerät. Gesehene Kartenteile bleiben für unterwegs.
const FASSUNG = "228spot-app-2", KACHELN = "228spot-kacheln";
const DATEIEN = ["./", "index.html", "stil.css", "symbole.js", "db.js", "orte.js", "licht.js", "foto.js", "app.js", "hessen.json", "manifest.webmanifest", "icon-180.png", "icon-512.png", "karte/maplibre-gl.js", "karte/maplibre-gl.css", "karte/stil.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x.startsWith("228spot-") && x !== FASSUNG && x !== KACHELN).map(x => caches.delete(x)))).then(() => self.clients.claim())));
let zahl = 0;
async function kachel(r) {
  const c = await caches.open(KACHELN), da = await c.match(r); if (da) return da;
  const a = await fetch(r); if (a.ok) { c.put(r, a.clone()).catch(() => {}); if (++zahl % 60 === 0) c.keys().then(k => k.length > 900 && Promise.all(k.slice(0, k.length - 700).map(x => c.delete(x)))); } return a;
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET") return;
  if (u.origin === location.origin && u.href.startsWith(self.registration.scope)) e.respondWith(caches.open(FASSUNG).then(c => c.match(e.request.mode === "navigate" ? "index.html" : e.request, { ignoreSearch: true })).then(t => t || fetch(e.request)));
  // Die Beschreibung der Kartendaten zuerst frisch holen, sie zeigt auf den jeweils neuesten Stand.
  else if (u.hostname === "tiles.openfreemap.org" && u.pathname === "/planet") e.respondWith(fetch(e.request).then(a => { const k = a.clone(); caches.open(KACHELN).then(c => c.put(e.request, k)); return a; }).catch(() => caches.match(e.request)));
  else if (u.hostname === "tiles.openfreemap.org" || u.hostname === "www.gds-srv.hessen.de") e.respondWith(kachel(e.request));
});
