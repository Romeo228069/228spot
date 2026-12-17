"use strict";
// Alles liegt auf diesem Gerät: Werte, Spots und Bilder.
const DB = (() => {
  let offen;
  const auf = () => offen ||= new Promise((ok, nein) => {
    const r = indexedDB.open("228spot", 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("werte"); d.createObjectStore("spots", { keyPath: "id" }); d.createObjectStore("bilder"); };
    r.onsuccess = () => { r.result.onclose = () => offen = null; r.result.onversionchange = () => { r.result.close(); offen = null; }; ok(r.result); };
    r.onerror = () => { offen = null; nein(r.error); };
  });
  const tu = async (lager, art, f) => {
    const db = await auf();
    return new Promise((ok, nein) => {
      const t = db.transaction(lager, art); let r;
      t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => nein(t.error);
      r = f(n => t.objectStore(n));
    });
  };
  return {
    wert: k => tu("werte", "readonly", s => s("werte").get(k)),
    setze: (k, v) => tu("werte", "readwrite", s => s("werte").put(v, k)),
    spots: () => tu("spots", "readonly", s => s("spots").getAll()),
    spot: x => tu("spots", "readwrite", s => s("spots").put(x)),
    bild: id => tu("bilder", "readonly", s => s("bilder").get(id)),
    // Spot und seine neuen Bilder in einem Zug: entweder ist beides gesichert oder nichts.
    ablegen: (x, bilder) => tu(["spots", "bilder"], "readwrite", s => { for (const [id, b] of bilder) s("bilder").put(b, id); return s("spots").put(x); }),
    loesche: x => tu(["spots", "bilder"], "readwrite", s => { x.fotos.forEach(f => s("bilder").delete(f.id)); return s("spots").delete(x.id); })
  };
})();
