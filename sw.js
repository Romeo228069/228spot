importScripts("db.js");
const LAGER = "228spot-v1";
const DATEIEN = ["./", "index.html", "stil.css", "app.js", "db.js", "schluessel.js", "manifest.webmanifest", "icon-180.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // Andere Seiten teilen sich diese Adresse, deshalb nur eigene Lager aufräumen.
  e.waitUntil(caches.keys()
    .then(n => Promise.all(n.filter(x => x.startsWith("228spot-") && x !== LAGER).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.searchParams.has("netzprobe")) return;
  e.respondWith(caches.open(LAGER)
    .then(c => c.match(e.request.mode === "navigate" ? "index.html" : e.request, { ignoreSearch: true }))
    .then(t => t || fetch(e.request)));
});

// Das Signal ist leer. Fotozahl und Wetter holt das iPhone selbst, genau so soll es später freitags laufen.
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    let fotos = "unbekannt", wetter = "Wetter nicht erreichbar";
    try { fotos = await DB.fotoZahl(); } catch {}
    const halt = new AbortController(), uhr = setTimeout(() => halt.abort(), 8000);
    try {
      const a = await fetch("https://api.open-meteo.com/v1/forecast?latitude=50.11&longitude=8.68&current=temperature_2m,cloud_cover", { signal: halt.signal });
      const c = (await a.json()).current;
      wetter = `Frankfurt ${Math.round(c.temperature_2m)} Grad, ${c.cloud_cover} % Wolken`;
    } catch {} finally { clearTimeout(uhr); }
    await self.registration.showNotification("228SPOT Test", { body: `Testfotos auf dem iPhone: ${fotos}. ${wetter}.`, icon: "icon-512.png", tag: "228spot-test" });
    try { await DB.setze("push", { zeit: Date.now(), fotos, wetter }); } catch {}
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const offen = (await clients.matchAll({ type: "window", includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    return offen ? offen.focus() : clients.openWindow("./");
  })());
});
