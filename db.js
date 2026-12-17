// Kleiner Speicher, den Seite und Service Worker gemeinsam nutzen.
self.DB = (() => {
  const NAME = "228spot-test";
  const auf = () => new Promise((ok, nein) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("werte"); r.result.createObjectStore("fotos", { autoIncrement: true }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => nein(r.error);
  });
  const tu = async (lager, art, f) => {
    const db = await auf();
    try {
      return await new Promise((ok, nein) => {
        const t = db.transaction(lager, art), r = f(t.objectStore(lager));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => nein(t.error);
      });
    } finally { db.close(); }
  };
  return {
    hole: k => tu("werte", "readonly", s => s.get(k)),
    setze: (k, v) => tu("werte", "readwrite", s => s.put(v, k)),
    foto: b => tu("fotos", "readwrite", s => s.add(b)),
    fotoZahl: () => tu("fotos", "readonly", s => s.count())
  };
})();
