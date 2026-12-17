"use strict";
const $ = s => document.querySelector(s), breit = matchMedia("(min-width: 900px)"), ruhig = matchMedia("(prefers-reduced-motion: reduce)");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const klemme = (x, a, b) => Math.min(b, Math.max(a, x)), { KAT, weit } = ORTE, MITTE = [50.11, 8.682];
const uhr = ms => new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const HIMMEL = ["Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest"], richtung = k => HIMMEL[Math.round(k / 45) % 8];
const ZEITEN = ["Morgen", "Mittag", "Golden Hour", "Blaue Stunde", "Nacht"], WETTER = ["Sonne", "Bewölkt", "Regen", "Nebel"];
const WARUM = {
  aussicht: "Weiter Blick für Totalen und Zeitraffer. Vor Ort prüfen, ob Bäume die Sicht verdecken.",
  bruecke: "Fluchtlinien, Geländer als Vordergrund und oft Spiegelung. Stark, wenn die Lichter schon an sind und der Himmel noch blau ist.",
  wasser: "Spiegelungen bei wenig Wind, Dunst am frühen Morgen.",
  architektur: "Klare Linien. In der Blauen Stunde halten sich Fensterlicht und Himmel die Waage.",
  industrie: "Harte Formen und Silhouetten gegen tiefes Licht.", ruine: "Struktur im Stein kommt bei flachem Seitenlicht heraus.",
  kunst: "Farbiger Hintergrund für Porträts. Bewölkter Himmel macht das Licht gleichmäßig.",
  parkdeck: "Oben oft freier Himmel, unten trocken bei Regen. Drehen nur mit Erlaubnis des Betreibers.",
  tunnel: "Trocken bei jedem Wetter, Gegenlicht an den Enden, starker Hall im Ton.",
  treppe: "Höhe und Rhythmus für Bewegung auf die Kamera zu.", natur: "Weiches Licht zwischen Bäumen, ruhiger Hintergrund."
};
let ichZeit = 0, spots = [], empf = [], wetter = null, ich = null, ichWacht = null, zeitraum = "jetzt", mittel = "rad", filter = null, sicht = { art: "start" }, karte, kartenDa = false;
const bildUrl = new Map();

// ---------- Kleine Helfer ----------
let meldungUhr;
function melde(text, knopf, tun) {
  const m = $("#meldung"); m.innerHTML = `<span>${esc(text)}</span>${knopf ? `<button>${esc(knopf)}</button>` : ""}`;
  if (knopf) m.querySelector("button").onclick = () => { m.classList.remove("da"); tun(); };
  m.classList.add("da"); clearTimeout(meldungUhr); meldungUhr = setTimeout(() => m.classList.remove("da"), knopf ? 7000 : 4200);
}
const fehler = (was, f) => { console.warn(was, f); melde(was); };
const hier = () => ich || MITTE;
const entfernung = o => weit(...hier(), o.lat, o.lon);
const strecke = m => m < 950 ? Math.max(10, Math.round(m / 10) * 10) + " m" : (m / 1000).toLocaleString("de-DE", { maximumFractionDigits: m < 1e4 ? 1 : 0 }) + " km";
const abstandText = o => strecke(entfernung(o)) + (ich ? "" : " ab Frankfurt Mitte");
const MITTEL = { rad: ["mit dem Rad", 15, "bike", "cycling"], auto: ["mit dem Auto", 32, "car", "driving"], fuss: ["zu Fuß", 4.8, "foot", "walking"] };
const schaetze = o => Math.round(entfernung(o) * 1.3 / 1000 / MITTEL[mittel][1] * 60) + (mittel === "auto" ? 4 : 0);
async function bild(id, art = "klein") {
  const k = id + art; if (bildUrl.has(k)) return bildUrl.get(k);
  const b = await DB.bild(id); if (!b) return "";
  const u = URL.createObjectURL(b[art]); if (art === "klein") bildUrl.set(k, u); return u;
}
async function fuelleBilder(wurzel) { for (const i of wurzel.querySelectorAll("img[data-bild]")) { const id = i.dataset.bild; i.removeAttribute("data-bild"); bild(id).then(u => u && (i.src = u)).catch(() => {}); } }
const nameVon = o => o.name || o.n || (o.a === "aussicht" ? "Aussichtspunkt" : o.a ? KAT[o.a].wort : "Markierte Stelle");
const alsOrt = o => o.eigen ? o : { ...o, kurs: o.k };

// ---------- Blatt ----------
const Blatt = {
  y: 0, rast: 1, lauf: 0,
  hoehe() { return $("#blatt").offsetHeight; },
  rasten() { const h = this.hoehe(); return [h - 94 - parseFloat(getComputedStyle($("#inhalt")).paddingBottom) + 40, Math.round(h - innerHeight * .46), 0]; },
  male(y) { this.y = y; $("#blatt").style.transform = `translateY(${y}px)`; document.documentElement.style.setProperty("--blatt", Math.min(this.hoehe() - y, innerHeight * .46) + "px"); },
  geh(r, v = 0) {
    this.rast = r; $("#blatt").classList.toggle("oben", r === 2); if (r !== 2) $("#inhalt").scrollTop = 0;
    cancelAnimationFrame(this.lauf); const ziel = this.rasten()[r]; if (breit.matches || ruhig.matches || document.hidden) return this.male(ziel);
    const w = 2 * Math.PI / .4, z = .86; let x = this.y, t = performance.now();
    const s = n => { let d = Math.min(.05, (n - t) / 1000); t = n; while (d > 0) { const h = Math.min(d, .004); v += (-w * w * (x - ziel) - 2 * z * w * v) * h; x += v * h; d -= h; }
      if (Math.abs(x - ziel) < .3 && Math.abs(v) < 4) return this.male(ziel); this.male(Math.max(-12, x)); this.lauf = requestAnimationFrame(s); };
    this.lauf = requestAnimationFrame(s);
  },
  bau() {
    const b = $("#blatt"); let a = null, gezogen = false;
    const los = (x, y, ziel) => { if (breit.matches || ziel.closest("input[type=range],textarea")) return; cancelAnimationFrame(this.lauf); gezogen = false; a = { x, y, y0: this.y, alt: [[performance.now(), y]], imInhalt: !!ziel.closest("#inhalt"), an: false }; };
    const zug = (x, y, e) => {
      if (!a) return; const dx = x - a.x, dy = y - a.y;
      if (!a.an) {
        if (Math.hypot(dx, dy) < 7) return;
        if (Math.abs(dx) > Math.abs(dy) || (a.imInhalt && this.rast === 2 && ($("#inhalt").scrollTop > 0 || dy < 0))) { a = null; return; }
        a.an = gezogen = true; a.y = y; $("#blatt").classList.remove("oben"); document.activeElement?.blur?.();
      }
      e.cancelable && e.preventDefault(); a.alt.push([performance.now(), y]); if (a.alt.length > 5) a.alt.shift();
      this.male(klemme(a.y0 + y - a.y, -10, this.hoehe() - 60));
    };
    const ende = () => {
      if (!a?.an) { if (a) this.geh(this.rast); a = null; return; } const [t, y] = a.alt[0], l = a.alt.at(-1), v = (l[1] - y) / Math.max(.016, (l[0] - t) / 1000); a = null;
      const ziel = this.y + v * .16, r = this.rasten(); this.geh(r.reduce((n, p, i) => Math.abs(p - ziel) < Math.abs(r[n] - ziel) ? i : n, 0), v);
    };
    // Am berührten Element lauschen: Es bekommt die Bewegung auch dann noch, wenn der Inhalt währenddessen neu gezeichnet wird.
    const ziehe = e => zug(e.touches[0].clientX, e.touches[0].clientY, e), fertig = e => { const t = e.currentTarget; t.removeEventListener("touchmove", ziehe); t.removeEventListener("touchend", fertig); t.removeEventListener("touchcancel", fertig); ende(); };
    b.addEventListener("touchstart", e => { if (e.touches.length !== 1) return; const t = e.target; los(e.touches[0].clientX, e.touches[0].clientY, t); t.addEventListener("touchmove", ziehe, { passive: false }); t.addEventListener("touchend", fertig); t.addEventListener("touchcancel", fertig); }, { passive: true });
    b.addEventListener("mousedown", e => { if (e.button || e.target.closest("input,textarea")) return; los(e.clientX, e.clientY, e.target); });
    addEventListener("mousemove", e => a && zug(e.clientX, e.clientY, e)); addEventListener("mouseup", () => a && ende());
    b.addEventListener("click", e => { if (gezogen) { gezogen = false; e.preventDefault(); e.stopPropagation(); } }, true);
    $("#griff").onclick = () => this.geh(this.rast === 2 ? 0 : this.rast + 1);
    addEventListener("resize", () => this.geh(this.rast)); this.male(this.rasten()[1]); this.geh(1);
  }
};
const rand = () => breit.matches ? { left: 420, top: 20, right: 20, bottom: 20 } : { top: 70, bottom: Math.min(innerHeight * .46, Blatt.hoehe() - Blatt.rasten()[Math.min(1, Blatt.rast)]) + 10, left: 10, right: 10 };
const flieg = (o, zoom) => kartenDa && karte.easeTo({ center: [o.lon, o.lat], zoom: Math.max(karte.getZoom(), zoom || 15), padding: rand(), duration: ruhig.matches ? 0 : 900 });

// ---------- Karte ----------
const marken = new Map(); let nadel, scheibe, ichMarke;
function baueKarte() {
  karte = new maplibregl.Map({ container: "karte", style: "karte/stil.json", center: [MITTE[1], MITTE[0]], zoom: 12.2, maxPitch: 70, attributionControl: false, locale: { "AttributionControl.ToggleAttribution": "Quellen der Karte", "Map.Title": "Karte" } });
  karte.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' }), "bottom-left");
  karte.on("load", () => {
    kartenDa = true; document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    karte.setPadding(rand());
    const text = karte.getStyle().layers.find(l => l.type === "symbol").id;
    karte.addSource("luft", { type: "raster", tileSize: 512, minzoom: 9, maxzoom: 19, bounds: [7.7, 49.35, 10.3, 51.7], attribution: "Luftbild: Hessische Verwaltung für Bodenmanagement und Geoinformation",
      tiles: ["https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=he_dop20_rgb&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=512&HEIGHT=512&FORMAT=image/jpeg"] });
    karte.addLayer({ id: "luft", type: "raster", source: "luft", layout: { visibility: "none" } }, text);
    karte.addSource("empf", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    Promise.all(Object.entries(KAT).map(([k, v]) => new Promise(ok => {
      const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 96; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 96, 96); karte.addImage("k-" + k, x.getImageData(0, 0, 96, 96), { pixelRatio: 3 }); ok(); }; i.onerror = ok;
      i.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="${v.farbe}" stroke="#fff" stroke-width="2"/><g transform="translate(7.6 7.6) scale(.7)" fill="#fff" color="#fff">${SYMBOLE[k].replaceAll("currentColor", "#fff")}</g></svg>`);
    }))).then(() => {
      karte.addLayer({ id: "empf", type: "symbol", source: "empf", minzoom: 8, layout: { "icon-image": ["concat", "k-", ["get", "a"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 9, .62, 14, .95, 17, 1.15], "icon-padding": ["interpolate", ["linear"], ["zoom"], 10, ["literal", [9]], 15, ["literal", [2]]], "symbol-sort-key": ["-", 0, ["get", "g"]],
        "text-field": ["step", ["zoom"], "", 13, ["get", "n"]], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-anchor": "top", "text-offset": [0, 1.35], "text-max-width": 9, "text-optional": true }, paint: { "text-color": "#2c3a35", "text-halo-color": "#fff", "text-halo-width": 1.6 } });
      zeigeEmpf();
    });
    zeigeSpots(); waehle();
  });
  karte.on("click", e => {
    if (sicht.art === "setzen") return; schliesseMenue();
    const p = e.point, f = karte.getLayer("empf") ? karte.queryRenderedFeatures([[p.x - 12, p.y - 12], [p.x + 12, p.y + 12]], { layers: ["empf"] })[0] : null;
    if (f) { const o = empf.find(x => x.id === f.properties.id); if (o) return zeigeOrt(o); }
    if (!breit.matches) Blatt.geh(0);
  });
  // Lange drücken oder Rechtsklick markiert eine Stelle.
  let druck; const markiere = l => { if (sicht.art !== "setzen") neueStelle(l.lat, l.lng); };
  karte.on("contextmenu", e => { clearTimeout(druck); markiere(e.lngLat); });
  karte.on("touchstart", e => { clearTimeout(druck); if (e.originalEvent.touches.length === 1 && !e.originalEvent.target.closest?.(".marke")) druck = setTimeout(() => { navigator.vibrate?.(10); markiere(e.lngLat); }, 560); });
  for (const n of ["touchmove", "touchend", "touchcancel", "movestart"]) karte.on(n, () => clearTimeout(druck));
  karte.on("moveend", pruefeGebiet); karte.on("error", e => console.warn("Karte:", e.error?.message));
}
function zeigeEmpf() { karte?.getSource("empf")?.setData({ type: "FeatureCollection", features: empf.filter(o => (!filter || o.a === filter) && !spots.some(s => s.quelle === o.id || (o.n && s.name === o.n && weit(s.lat, s.lon, o.lat, o.lon) < 200))).map(o => ({ type: "Feature", geometry: { type: "Point", coordinates: [o.lon, o.lat] }, properties: { id: o.id, a: o.a, n: o.n || "", g: o.g } })) }); }
function zeigeSpots() {
  if (!kartenDa) return; const da = new Set();
  for (const s of spots) {
    if (s.lat == null) continue; da.add(s.id); let m = marken.get(s.id);
    if (!m) { const e = document.createElement("button"); e.className = "marke"; e.addEventListener("click", ev => { ev.stopPropagation(); zeigeOrt(spots.find(x => x.id === s.id)); }); m = new maplibregl.Marker({ element: e }).setLngLat([s.lon, s.lat]).addTo(karte); marken.set(s.id, m); }
    m.setLngLat([s.lon, s.lat]); const e = m.getElement(); e.setAttribute("aria-label", "Spot " + nameVon(s)); e.classList.toggle("fertig", !!s.gedreht); e.classList.toggle("an", sicht.o?.id === s.id);
    const f = s.fotos[0]?.id || ""; if (e.dataset.f !== f) { e.dataset.f = f; e.innerHTML = f ? "" : sy("ort"); e.style.backgroundImage = ""; if (f) bild(f).then(u => e.style.backgroundImage = `url(${u})`).catch(() => {}); }
  }
  for (const [id, m] of marken) if (!da.has(id)) { m.remove(); marken.delete(id); }
}
function waehle() {
  if (!kartenDa) return; nadel?.remove(); scheibe?.remove(); nadel = scheibe = null; zeigeSpots(); const o = sicht.art === "ort" && sicht.o; if (!o || o.lat == null) return;
  const e = document.createElement("div"); e.className = "scheibe"; scheibe = new maplibregl.Marker({ element: e, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat([o.lon, o.lat]).addTo(karte);
  if (!o.eigen) { const n = document.createElement("div"); n.className = "nadel"; n.innerHTML = `<svg viewBox="0 0 44 54"><path d="M22 54C18 44 3 34 3 19a19 19 0 1 1 38 0c0 15-15 25-19 35Z" fill="${o.a ? KAT[o.a].farbe : "#00705f"}"/><g transform="translate(10.5 7.500) scale(.96)" fill="#fff" color="#fff">${SYMBOLE[o.a || "ort"]}</g></svg>`; nadel = new maplibregl.Marker({ element: n, anchor: "bottom" }).setLngLat([o.lon, o.lat]).addTo(karte); }
}
const punktAuf = (az, r) => [150 + r * Math.sin(az * Math.PI / 180), 150 - r * Math.cos(az * Math.PI / 180)].map(x => x.toFixed(1)).join(" ");
function maleScheibe(o, ms) {
  if (!scheibe) return; const s = Licht.sonne(ms, o.lat, o.lon), tag = new Date(ms), auf = Licht.zeit(-.833, tag, o.lat, o.lon, 1), unter = Licht.zeit(-.833, tag, o.lat, o.lon, 0); let h = "";
  const kurs = o.kurs ?? o.k;
  if (kurs != null) { const w = Math.atan(18 / (o.fotos?.[0]?.mm || 26)) * 180 / Math.PI; h += `<path d="M150 150L${punktAuf(kurs - w, 96)}A96 96 0 0 1 ${punktAuf(kurs + w, 96)}Z" fill="#00a88c" fill-opacity=".26" stroke="#00705f" stroke-opacity=".6"/>`; }
  if (auf && unter) { const a = Licht.sonne(auf, o.lat, o.lon).az, b = Licht.sonne(unter, o.lat, o.lon).az; h += `<path d="M${punktAuf(a, 124)}A124 124 0 ${b - a > 180 ? 1 : 0} 1 ${punktAuf(b, 124)}" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-opacity=".9"/><path d="M${punktAuf(a, 124)}A124 124 0 ${b - a > 180 ? 1 : 0} 1 ${punktAuf(b, 124)}" fill="none" stroke="#ffb52e" stroke-width="6" stroke-linecap="round"/>`; }
  if (s.h > -6) h += `<path d="M150 150L${punktAuf(s.az, 124)}" stroke="${s.h > -.833 ? "#f59a00" : "#5f78c8"}" stroke-width="4" stroke-linecap="round"/>${s.h > 0 ? `<path d="M150 150L${punktAuf(s.az + 180, klemme(16 / Math.tan(s.h * Math.PI / 180), 24, 112))}" stroke="#2b3550" stroke-opacity=".45" stroke-width="7" stroke-linecap="round"/>` : ""}<circle cx="${punktAuf(s.az, 124).split(" ")[0]}" cy="${punktAuf(s.az, 124).split(" ")[1]}" r="13" fill="${s.h > 6 ? "#ffc838" : s.h > -.833 ? "#ff9330" : "#6f86d6"}" stroke="#fff" stroke-width="4"/>`;
  scheibe.getElement().innerHTML = `<svg viewBox="0 0 300 300" width="300" height="300" aria-hidden="true">${h}</svg>`;
  if (kartenDa) karte.setLight({ anchor: "map", color: s.h < 6 ? "#fff0dc" : "#fffaf2", intensity: s.h < -.8 ? .1 : .28, position: [1.3, s.az, klemme(90 - s.h, 5, 88)] });
}
// Außerhalb von Hessen werden Orte erst auf Wunsch geladen.
const geladen = [];
function pruefeGebiet() {
  const c = karte.getCenter(), z = karte.getZoom(); const r = karte.getBounds();
  $("#gebiet").hidden = !(sicht.art !== "setzen" && empf.length && z >= 10.5 && !geladen.some(g => weit(g[0], g[1], c.lat, c.lng) < 5000) && !empf.some(o => o.lat > r.getSouth() && o.lat < r.getNorth() && o.lon > r.getWest() && o.lon < r.getEast()));
}
async function ladeGebiet() {
  const c = karte.getCenter(), k = $("#gebiet"); k.disabled = true; k.textContent = "Suche Drehorte…";
  try {
    let j; const q = ORTE.abfrage(`(around:9000,${c.lat.toFixed(2)},${c.lng.toFixed(2)})`).replace("timeout:90", "timeout:25");
    for (const d of ORTE.DIENSTE) { const h = new AbortController(), u = setTimeout(() => h.abort(), 22000); try { const a = await fetch(d, { method: "POST", body: new URLSearchParams({ data: q }), signal: h.signal }); j = JSON.parse(await a.text()); if (!j.remark) break; j = null; } catch { j = null; } finally { clearTimeout(u); } }
    if (!j) throw new Error("kein Dienst");
    const neu = ORTE.ordne(j.elements).filter(o => !empf.some(e => e.id === o.id)); empf.push(...neu); geladen.push([c.lat, c.lng]); zeigeEmpf(); melde(neu.length ? `${neu.length} Drehorte gefunden` : "Hier ist nichts Passendes eingetragen"); if (sicht.art === "start") start();
  } catch (f) { fehler("Die Ortssuche antwortet gerade nicht. Versuch es später noch einmal.", f); }
  k.disabled = false; k.textContent = "Hier nach Drehorten suchen"; pruefeGebiet();
}

// ---------- Was passt wann ----------
const RAUM = { jetzt: "Jetzt", abend: "Heute Abend", morgen: "Morgen früh", wochenende: "Wochenende" };
function zeitpunkte(raum) {
  const [lat, lon] = hier(), j = Date.now(), f = n => Licht.fenster(Licht.tagPlus(n), lat, lon);
  if (raum === "jetzt") { const w = f(0).find(x => x.von <= j && j < x.bis); return [{ ms: j, f: w, jetzt: true }]; }
  if (raum === "abend") { const l = f(0).filter(x => !x.morgens && x.bis > j + 6e5).map(x => ({ ms: Math.max(x.mitte, j), f: x })); return l.length ? l : [{ ms: Math.max(j, new Date().setHours(20, 0, 0, 0)) }]; }
  if (raum === "morgen") return f(1).filter(x => x.morgens).map(x => ({ ms: x.mitte, f: x }));
  const t = new Date().getDay(), tage = t === 0 ? [0] : [6 - t, 7 - t];
  return tage.flatMap(n => [...f(n).map(x => ({ ms: x.mitte, f: x })), { ms: Licht.tagPlus(n).getTime() }]).filter(x => x.ms > j);
}
const wannText = (z, raum) => { const tag = raum === "wochenende" ? new Date(z.ms).toLocaleDateString("de-DE", { weekday: "short" }) + " " : raum === "morgen" ? "Morgen " : ""; return z.f ? `${tag}${Licht.WORT[z.f.art]} ${z.jetzt ? "bis " + uhr(z.f.bis) : "ab " + uhr(z.f.von)}` : z.jetzt ? Licht.WORT[Licht.art(Licht.sonne(z.ms, ...hier()).h)] : `${tag}${Licht.WORT[Licht.art(Licht.sonne(z.ms, ...hier()).h)]} um ${uhr(z.ms)}`; };
const blickSatz = (s, k) => { const t = Licht.seite(s.az, k); return s.h > -.833 ? t : t === "Gegenlicht" ? "heller Himmel voraus" : t === "Sonne im Rücken" ? "heller Himmel im Rücken" : t.replace("Sonne", "heller Himmel"); };
function satz(o, e, raum) {
  const t = [wannText(e.z, raum)], k = o.kurs ?? o.k;
  if (k != null && e.sonne.h > -1) t.push(blickSatz(e.sonne, k)); else if (e.wetter) t.push(e.wetter.art === "Sonne" ? "klarer Himmel" : e.wetter.art === "Bewölkt" ? `${e.wetter.wolken} % Wolken` : e.wetter.art);
  if (ich) t.push(`${o._min != null ? "" : "etwa "}${o._min ?? schaetze(o)} Min. ${MITTEL[mittel][0]}`); else t.push(abstandText(o));
  return t.join(", ") + ".";
}
function besteVon(liste, zeiten) { return liste.map(o => { let b = null; for (const z of zeiten) { const w = Licht.werte(o, z.ms, wetter, o._min ?? schaetze(o)); if (!b || w.punkte > b.punkte) b = { ...w, z }; } return { o, e: b }; }).sort((a, b) => b.e.punkte - a.e.punkte); }
function vorschlaege(raum) {
  const z = zeitpunkte(raum), nah = empf.filter(o => (o.n || o.f) && entfernung(o) < 20000 && !spots.some(s => s.quelle === o.id || (o.n && s.name === o.n && weit(s.lat, s.lon, o.lat, o.lon) < 200))).map(alsOrt);
  const alle = besteVon([...spots.filter(s => s.lat != null && entfernung(s) < 120000), ...nah], z), aus = [];
  for (const v of alle) { if (aus.length === 3) break; if (v.o.eigen || !aus.some(x => !x.o.eigen && x.o.a === v.o.a)) aus.push(v); }
  let naechste = null;
  if (aus[0] && aus[0].e.punkte < 55) { const kand = alle.slice(0, 60).map(v => v.o); for (let n = 0; n < 6 && !naechste; n++) for (const f of Licht.fenster(Licht.tagPlus(n), ...hier())) if (f.mitte > Date.now()) { const b = besteVon(kand, [{ ms: f.mitte, f }])[0]; if (b.e.punkte >= 62) { naechste = { f, b }; break; } } }
  return { aus, naechste };
}
let wegLauf = 0, wegPause = 0;
async function wegzeiten(l) {
  const offen = l.filter(v => v.o._min == null).map(v => v.o); if (!ich || !offen.length || Date.now() < wegPause) return false;
  const nr = ++wegLauf, p = [[ich[1], ich[0]], ...offen.map(o => [o.lon, o.lat])].map(c => c.map(x => x.toFixed(4)).join(",")).join(";");
  try { const j = await Licht.hole(`https://routing.openstreetmap.de/routed-${MITTEL[mittel][2]}/table/v1/driving/${p}?sources=0`, 7000); if (nr !== wegLauf) return false; offen.forEach((o, i) => { const s = j.durations?.[0]?.[i + 1]; if (s != null) { o._min = Math.max(1, Math.round(s / 60)); const e = empf.find(x => x.id === o.id); if (e) e._min = o._min; } }); return true; } catch { wegPause = Date.now() + 6e5; return false; }
}

// ---------- Ansichten ----------
const eintrag = o => `<button class="eintrag" data-ort="${esc(o.id)}" style="--f:${o.a && !o.eigen ? KAT[o.a].farbe : "#00705f"}">${o.eigen && o.fotos[0] ? `<img data-bild="${esc(o.fotos[0].id)}" alt="" width="48" height="48">` : `<i class="punkt">${sy(o.eigen ? "ort" : o.a || "ort")}</i>`}<span><b>${esc(nameVon(o))}</b><small>${esc(o.eigen && o.lat == null ? "Ort fehlt noch" : [o.gedreht && "Gedreht", o.lat != null && abstandText(o), o.eigen && o.adr || (!o.eigen && o.a && KAT[o.a].wort)].filter(Boolean).join(" · "))}</small></span>${sy("rechts")}</button>`;
const suchkopf = (wert = "", zurueck = false) => `<div class="suchzeile">${zurueck ? `<button class="rund" data-zu aria-label="Suche schließen">${sy("zu")}</button>` : ""}<label class="suchfeld">${sy("lupe")}<input id="suche" name="suche" type="search" autocomplete="off" enterkeyhint="search" aria-label="Ort oder Motiv suchen" placeholder="Ort oder Motiv, z. B. Brücke…" value="${esc(wert)}"></label>${zurueck ? "" : `<button class="rund haupt" id="plus" aria-label="Spot hinzufügen" aria-haspopup="menu" aria-expanded="false">${sy("plus")}</button>`}</div>`;
function setzeSicht(s, kopf, inhalt, rast) {
  const wechsel = sicht.art !== s.art || sicht.o?.id !== s.o?.id; sicht = s; $("#kopf").innerHTML = kopf; $("#inhalt").innerHTML = inhalt; if (wechsel) $("#inhalt").scrollTop = 0;
  fuelleBilder($("#blatt")); $("#kreuz").hidden = s.art !== "setzen"; if (rast != null) Blatt.geh(rast); schliesseMenue(); waehle(); if (kartenDa) pruefeGebiet();
}
function start(rast) {
  if (filter) { filter = null; zeigeEmpf(); }
  const meine = [...spots].sort((a, b) => b.erstellt - a.erstellt);
  setzeSicht({ art: "start" }, suchkopf(), `
    <section><h2>Wann willst du los?</h2><div class="reihe" role="group" aria-label="Zeitraum">${Object.entries(RAUM).map(([k, v]) => `<button class="chip" data-raum="${k}" aria-pressed="${k === zeitraum}">${v}</button>`).join("")}</div></section>
    <section id="vorschlag"></section>
    <section><h2>Motive entdecken</h2><div class="reihe">${Object.entries(KAT).map(([k, v]) => `<button class="kat" data-kat="${k}" style="--f:${v.farbe}"><i class="punkt">${sy(k)}</i>${v.mehr}</button>`).join("")}</div></section>
    <section><div class="zeile"><h2>Meine Spots</h2>${meine.length > 5 ? `<button class="chip" data-alle>Alle ${meine.length}</button>` : ""}</div>${meine.length ? `<div class="liste">${meine.slice(0, 5).map(eintrag).join("")}</div>` : `<p class="leer">Lade ein Foto hoch, dann findet 228SPOT den Ort selbst. Oder halt eine Stelle auf der Karte gedrückt.</p>`}</section>
    <section><div class="liste"><button class="eintrag" data-einst><i class="punkt" style="--f:#6b7a74">${sy("regler")}</i><span><b>Sicherung und Einstellungen</b><small>${spots.length ? "Deine Spots liegen nur auf diesem Gerät" : "Wegzeit, Sicherung, Quellen"}</small></span>${sy("rechts")}</button></div></section>`, rast);
  maleVorschlag(); 
}
function maleVorschlag(fertig) {
  const z = $("#vorschlag"); if (!z) return; if (!empf.length && !spots.length) { z.innerHTML = `<p class="leise">Lade Empfehlungen…</p>`; return; }
  const { aus, naechste } = vorschlaege(zeitraum); if (!aus.length) { z.innerHTML = `<p class="leer">In deiner Nähe kenne ich noch keine Orte. Such auf der Karte eine Stadt und tippe auf „Hier nach Drehorten suchen“.</p>`; return; }
  const schwach = aus[0].e.punkte < 55;
  z.innerHTML = `<h2>${schwach ? "Am ehesten" : zeitraum === "jetzt" ? "Passt jetzt" : "Passt am besten"}</h2>${schwach ? `<p class="hinweis">Gerade passt nichts richtig gut.${naechste ? ` Besser: ${esc(nameVon(naechste.b.o))}, ${new Date(naechste.f.von).toLocaleDateString("de-DE", { weekday: "long" })} zur ${naechste.f.art === "blau" ? "Blauen Stunde" : "Golden Hour"} ab ${uhr(naechste.f.von)}.` : ""}</p>` : ""}<div class="reihe">${aus.map(({ o, e }) => `<button class="karte" data-ort="${esc(o.id)}" data-ms="${Math.round(e.z.ms)}" style="--f:${o.a ? KAT[o.a].farbe : "#00705f"}"><span class="bild">${sy(o.eigen ? "ort" : o.a)}${o.eigen && o.fotos[0] ? `<img data-bild="${esc(o.fotos[0].id)}" alt="">` : o.f ? `<img src="${esc(o.f)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span><span class="text"><b>${esc(nameVon(o))}</b><span>${esc(satz(o, e, zeitraum))}</span></span></button>`).join("")}</div>`;
  fuelleBilder(z); if (!fertig) Promise.all(aus.filter(v => !v.o.eigen && !v.o.f).map(v => fremdfoto(empf.find(x => x.id === v.o.id)))).then(l => l.some(Boolean) && $("#vorschlag") === z && maleVorschlag(true));
  if (!fertig) wegzeiten(aus).then(neu => neu && sicht.art === "start" && maleVorschlag(true));
}
function zeigeListe(art, rast = 1) {
  const c = karte?.getCenter(), m = c ? [c.lat, c.lng] : hier(); let l, titel;
  if (art === "meine") { titel = "Meine Spots"; l = spots.filter(s => !zeigeListe.nur || (zeigeListe.nur === "offen" ? !s.gedreht : !!s.gedreht)).sort((a, b) => (a.lat == null) - (b.lat == null) || entfernung(a) - entfernung(b)); }
  else { titel = KAT[art].mehr; filter = art; zeigeEmpf(); l = empf.filter(o => o.a === art && weit(...m, o.lat, o.lon) < 25000).map(o => [o.g - weit(...m, o.lat, o.lon) / 4000 + (o.n ? 2 : 0), o]).sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]); }
  setzeSicht({ art: "liste", was: art }, `<div class="kopfort"><div><h1>${titel}</h1><p class="leise">${art === "meine" ? "Nächste zuerst" : "Rund um den Kartenausschnitt"}</p></div><button class="rund klein" data-zu aria-label="Schließen">${sy("zu")}</button></div>`,
    `${art === "meine" ? `<div class="segment" role="group" aria-label="Status">${[["", "Alle"], ["offen", "Offen"], ["fertig", "Gedreht"]].map(([k, v]) => `<button data-nur="${k}" aria-pressed="${(zeigeListe.nur || "") === k}">${v}</button>`).join("")}</div>` : ""}${l.length ? `<div class="liste">${l.map(eintrag).join("")}</div>` : `<p class="leer">${art === "meine" ? "Hier ist noch kein Spot." : "In diesem Ausschnitt ist nichts eingetragen. Verschieb die Karte und versuch es noch einmal."}</p>`}`, rast);
  if (art !== "meine" && kartenDa && karte.getZoom() > 13) karte.easeTo({ zoom: 12.4, padding: rand() });
}
// Der Tag als Farbband: Nacht, Blaue Stunde, Golden Hour, Tageslicht.
function band(o, tag) { const a = new Date(tag); a.setHours(0, 0, 0, 0); const F = { nacht: "#2c3864", blau: "#6f8fe0", gold: "#ffb45c", tag: "#bfe6f7" }, t = []; for (let m = 0; m <= 1440; m += 12) t.push(`${F[Licht.art(Licht.sonne(+a + m * 6e4, o.lat, o.lon).h)]} ${(m / 14.4).toFixed(1)}%`); return `linear-gradient(90deg, ${t.join(", ")})`; }
function zeigeOrt(o, ms, rast = 1) {
  if (!o) return; schliesseMenue(); const e = o.eigen, k = o.a && KAT[o.a];
  if (!ms) { const f = o.lat != null && [0, 1].flatMap(n => Licht.fenster(Licht.tagPlus(n), o.lat, o.lon)).find(x => x.bis > Date.now()); ms = f ? Math.max(Date.now(), f.mitte) : Date.now(); }
  const f0 = o.fotos?.[0], damals = f0 && [new Date(f0.t).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }), o.lat != null && Licht.WORT[Licht.art(Licht.sonne(f0.t, o.lat, o.lon).h)], f0.kurs != null && "Blick " + richtung(f0.kurs), f0.mm && f0.mm + " mm", f0.wetter && `${f0.wetter.grad} Grad, ${f0.wetter.art}`].filter(Boolean).join(" · ");
  const gespeichert = !e && spots.find(s => s.quelle === o.id); if (gespeichert) return zeigeOrt(gespeichert, ms, rast);
  const ziel = o.lat != null ? `https://maps.apple.com/directions?destination=${o.lat.toFixed(6)},${o.lon.toFixed(6)}&mode=${MITTEL[mittel][3]}` : "";
  setzeSicht({ art: "ort", o, ms }, `<div class="kopfort"><div>${e ? `<input id="name" name="spotname" autocomplete="off" aria-label="Name des Spots" value="${esc(o.name || "")}" placeholder="Ohne Namen…">` : `<h1>${esc(nameVon(o))}</h1>`}<p class="leise">${esc([k && !e && k.wort, o.adr, o.lat != null && abstandText(o)].filter(Boolean).join(" · "))}</p></div><button class="rund klein" data-zu aria-label="Schließen">${sy("zu")}</button></div>`, `
    <div class="tasten">${o.lat != null ? `<a class="taste haupt" href="${ziel}" target="_blank" rel="noopener">${sy("route")}Route</a>` : `<button class="taste haupt" data-setzen>${sy("ort")}Ort setzen</button>`}${e ? `<label class="taste" for="datei-dazu">${sy("galerie")}Foto dazu</label><button class="taste" data-gedreht aria-pressed="${!!o.gedreht}">${sy("haken")}Gedreht</button>` : `<button class="taste" data-merken>${sy("stern")}Merken</button>`}</div>
    ${e && o.fotos.length ? `<div class="bilder">${o.fotos.map(f => `<figure><button data-gross="${esc(f.id)}" aria-label="Foto groß zeigen"><img data-bild="${esc(f.id)}" alt="Foto vom Spot" height="218"></button></figure>`).join("")}</div>` : `<div class="bilder" id="fremd"${o.f ? "" : " hidden"}>${o.f ? fremdbild(o) : ""}</div>`}
    ${damals ? `<p class="leise">Aufgenommen ${esc(damals)}</p>` : k ? `<p class="leise">${WARUM[o.a]}</p>` : ""}
    ${o.lat != null ? `<section class="feld"><div class="zeile"><h2>Licht</h2><div class="tagwahl"><button data-tag="-1" aria-label="Ein Tag zurück">${sy("rechts")}</button><span id="tagname"></span><button data-tag="1" aria-label="Ein Tag weiter">${sy("rechts")}</button></div></div><p id="uhrzeit"></p><p class="leise" id="lichttext"></p><div class="band"><input type="range" id="zeit" min="0" max="1435" step="5" aria-label="Uhrzeit"></div><div class="reihe" id="fenster" style="margin:0 -18px;padding:2px 18px"></div></section>` : ""}
    ${e ? `<section class="feld"><div class="gruppe"><p>Beste Zeit</p><div class="umbruch">${ZEITEN.map(t => `<button class="chip" data-tz="${t}" aria-pressed="${o.zeiten.includes(t)}">${t}</button>`).join("")}</div></div><div class="gruppe"><p>Bestes Wetter</p><div class="umbruch">${WETTER.map(t => `<button class="chip" data-tw="${t}" aria-pressed="${o.wetter.includes(t)}">${t}</button>`).join("")}</div></div><div class="gruppe"><p>Blickrichtung: <span id="blicktext">${o.kurs == null ? "noch offen" : richtung(o.kurs)}</span></p><input class="blick" id="blick" type="range" min="0" max="355" step="5" value="${o.kurs ?? 0}" aria-label="Blickrichtung in Grad"></div></section>
    <section><h2>Notiz</h2><textarea id="notiz" name="notiz" autocomplete="off" aria-label="Notiz" placeholder="Was willst du hier drehen?…">${esc(o.notiz)}</textarea></section>
    <div class="stapel"><button class="breit zweit" data-setzen>Ort auf der Karte ändern</button><button class="breit weg" data-loeschen>Spot löschen</button></div>` : ""}`, rast);
  if (o.lat != null) { flieg(o, 15.4); maleLicht(); Licht.wetter(o.lat, o.lon).then(w => { if (sicht.o === o) { sicht.w = w; maleLicht(); } }); }
  if (!o.fotos?.length && !o.f && o.lat != null) fremdfoto(o);
}
const sicherUrl = u => /^https:\/\/[a-z]+\.wikimedia\.org\//.test(u || "") ? esc(u) : "";
const fremdbild = o => sicherUrl(o.f) ? `<figure><img src="${sicherUrl(o.f)}" alt="Foto aus der Nähe" height="218" onerror="this.closest('figure').remove()"><figcaption>Foto aus der Nähe: <a href="${sicherUrl(o.q)}" target="_blank" rel="noopener">${esc(o.u)}, ${esc(o.l)}</a></figcaption></figure>` : "";
async function fremdfoto(o) {
  if (o._f) return false; Object.defineProperty(o, "_f", { value: true });
  const t = document.createElement("div"), rein = x => { t.innerHTML = ""; t.textContent = String(x || "").replace(/<[^>]*>/g, ""); return t.textContent.trim().slice(0, 60); };
  try {
    const j = await Licht.hole(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "geosearch", ggsnamespace: 6, ggscoord: o.lat.toFixed(5) + "|" + o.lon.toFixed(5), ggsradius: 150, ggslimit: 12, prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: 500, iiextmetadatafilter: "Artist|LicenseShortName" })}`);
    const x = Object.values(j.query?.pages || {}).map(p => ({ t: p.title, ...p.imageinfo?.[0] })).filter(i => i.mime === "image/jpeg" && i.width >= 1200 && i.width > i.height && !/plan|karte|schild|tafel|logo|stolperstein/i.test(i.t) && ORTE.passt(nameVon(o), i.t))[0]; if (!x) return;
    Object.assign(o, { f: x.thumburl.split("?")[0], q: x.descriptionurl, u: rein(x.extmetadata?.Artist?.value) || "Unbekannt", l: rein(x.extmetadata?.LicenseShortName?.value) });
    if (sicht.o === o && $("#fremd")) { $("#fremd").innerHTML = fremdbild(o); $("#fremd").hidden = false; }
    return true;
  } catch {}
}
function maleLicht() {
  const { o, ms, w } = sicht; if (sicht.art !== "ort" || !$("#zeit")) return; const d = new Date(ms), s = Licht.sonne(ms, o.lat, o.lon), x = Licht.bei(w || null, ms), k = o.kurs ?? o.k;
  const tagNr = Math.round((new Date(ms).setHours(12, 0, 0, 0) - Licht.tagPlus(0)) / 864e5);
  $("#tagname").textContent = tagNr === 0 ? "Heute" : tagNr === 1 ? "Morgen" : d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
  $("#uhrzeit").textContent = uhr(ms); $("#zeit").value = d.getHours() * 60 + d.getMinutes(); $("#zeit").setAttribute("aria-valuetext", uhr(ms) + ", " + Licht.WORT[Licht.art(s.h)]); $(".band").style.background = band(o, d);
  $("#lichttext").textContent = [Licht.WORT[Licht.art(s.h)], s.h > -6 && (k != null ? blickSatz(s, k) : (s.h > -.833 ? "Sonne" : "Himmel am hellsten") + " im " + richtung(s.az).replace(/^(Nord|Süd)$/, "$1en").replace(/ost$/i, m => m + "en").replace(/west$/i, m => m + "en")), x && `${x.grad} Grad, ${x.art === "Sonne" ? "sonnig" : x.art === "Bewölkt" ? `${x.wolken} % Wolken` : x.art}`].filter(Boolean).join(" · ");
  const f = Licht.fenster(d, o.lat, o.lon); $("#fenster").innerHTML = f.map(z => `<button class="chip" data-zeit="${Math.round(z.mitte)}" aria-pressed="${ms >= z.von && ms < z.bis}">${Licht.WORT[z.art]} ${uhr(z.von)}</button>`).join(""); maleScheibe(o, ms);
}
function einstellungen() {
  setzeSicht({ art: "einst" }, `<div class="kopfort"><div><h1>Einstellungen</h1></div><button class="rund klein" data-zu aria-label="Schließen">${sy("zu")}</button></div>`, `
    <section><h2>So bin ich unterwegs</h2><div class="segment" role="group" aria-label="Verkehrsmittel">${[["rad", "Rad"], ["auto", "Auto"], ["fuss", "Zu Fuß"]].map(([k, v]) => `<button data-mittel="${k}" aria-pressed="${k === mittel}">${v}</button>`).join("")}</div></section>
    <section><h2>Sicherung</h2><p class="leise" style="margin-bottom:12px">Deine Spots und Fotos liegen nur auf diesem Gerät. Wenn du 228SPOT vom Home-Bildschirm löschst, sind sie weg. Leg dir deshalb ab und zu eine Sicherung ab.</p><div class="stapel"><button class="breit" data-export>${spots.length} ${spots.length === 1 ? "Spot" : "Spots"} sichern</button><button class="breit zweit" data-import>Sicherung laden</button></div></section>
    <section class="leise quellen"><h2>Quellen</h2><p>Karte und Orte: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, OpenFreeMap, Photon und FOSSGIS. Wetter: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>. Vorschaufotos: Wikimedia Commons. Luftbild: Hessische Verwaltung für Bodenmanagement und Geoinformation.</p><p style="margin-top:8px">Für Adresse, Wetter und Wegzeit gehen Koordinaten an diese Dienste. Deine Fotos bleiben hier.</p></section>`, 2);
}

// ---------- Suche ----------
let suchUhr, suchHalt, treffer = [];
function suche(text) {
  const t = text.trim().toLowerCase(); clearTimeout(suchUhr); suchHalt?.abort(); if (!t) { treffer = []; $("#inhalt").innerHTML = `<div class="umbruch">${Object.entries(KAT).map(([k, v]) => `<button class="chip" data-kat="${k}">${v.mehr}</button>`).join("")}</div>`; return; }
  const kat = Object.entries(KAT).filter(([, v]) => t.split(/\s+/).some(w => w.length > 2 && (v.mehr.toLowerCase().includes(w) || v.suche.split(" ").some(s => s.startsWith(w) || (s.length > 4 && w.startsWith(s))))));
  const mein = spots.filter(s => [s.name, s.adr, s.notiz, ...s.zeiten, ...s.wetter].join(" ").toLowerCase().includes(t)).slice(0, 6), emp = empf.filter(o => o.n && o.n.toLowerCase().includes(t)).sort((a, b) => entfernung(a) / 3000 - a.g - entfernung(b) / 3000 + b.g).slice(0, 6);
  const male = (laedt, schief) => { if (sicht.art !== "suche") return; $("#inhalt").innerHTML = `${kat.length ? `<div class="umbruch">${kat.map(([k, v]) => `<button class="chip" data-kat="${k}">${v.mehr}</button>`).join("")}</div>` : ""}${mein.length ? `<section><h2>Meine Spots</h2><div class="liste">${mein.map(eintrag).join("")}</div></section>` : ""}${emp.length ? `<section><h2>Drehorte</h2><div class="liste">${emp.map(eintrag).join("")}</div></section>` : ""}${treffer.length ? `<section><h2>Auf der Karte</h2><div class="liste">${treffer.map(eintrag).join("")}</div></section>` : laedt ? `<p class="leise">Suche…</p>` : schief ? `<p class="leer">Die Kartensuche braucht Netz. Deine Spots und die Drehorte in Hessen findest du auch ohne.</p>` : !mein.length && !emp.length && !kat.length ? `<p class="leer">Nichts gefunden. Versuch es mit Straße und Stadt.</p>` : ""}`; fuelleBilder($("#inhalt")); };
  treffer = []; male(true);
  suchUhr = setTimeout(async () => {
    const h = suchHalt = new AbortController(), c = karte?.getCenter() || { lat: MITTE[0], lng: MITTE[1] };
    try {
      const a = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q: text.trim(), lat: c.lat.toFixed(1), lon: c.lng.toFixed(1), lang: "de", limit: 7 })}`, { signal: h.signal }); const j = await a.json();
      treffer = j.features.map(f => { const p = f.properties; return { id: "p" + p.osm_type + p.osm_id, n: p.name || [p.street, p.housenumber].filter(Boolean).join(" "), adr: [p.name && p.street, p.district, p.city, !p.city && p.state].filter(Boolean).join(", "), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], g: 0 }; }).filter((o, i, l) => !emp.some(x => x.n === o.n && weit(x.lat, x.lon, o.lat, o.lon) < 250) && l.findIndex(x => x.n === o.n && weit(x.lat, x.lon, o.lat, o.lon) < 250) === i); male();
    } catch (f) { if (f.name !== "AbortError") male(false, true); }
  }, 280);
}

// ---------- Spots ----------
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const leererSpot = x => ({ id: neueId(), eigen: true, name: "", adr: "", lat: null, lon: null, kurs: null, zeiten: [], wetter: [], notiz: "", gedreht: null, erstellt: Date.now(), fotos: [], ...x });
const rein = ({ _min, ...s }) => s;
const sichere = s => DB.spot(rein(s)).catch(f => fehler("Das ließ sich nicht sichern. Ist der Speicher voll?", f));
async function nachtragen(s) {
  if (s.lat == null) return; let neu = false;
  if (!s.adr) try {
    const p = (await Licht.hole(`https://photon.komoot.io/reverse?lat=${s.lat.toFixed(5)}&lon=${s.lon.toFixed(5)}&lang=de`)).features[0]?.properties;
    if (p) { s.adr = [p.type === "house" || p.type === "street" || !p.street ? [p.street || (p.type === "street" ? p.name : ""), p.housenumber].filter(Boolean).join(" ") : p.street, p.district && p.district !== p.city ? p.district : "", p.city || p.county].filter(Boolean).join(", "); if (!s.name) { const n = empf.filter(o => o.n && weit(s.lat, s.lon, o.lat, o.lon) < 70).sort((a, b) => b.g - a.g)[0]; s.name = n?.n || p.name || p.street || p.city || ""; } neu = true; }
  } catch {}
  for (const f of s.fotos) if (!f.wetter) try { f.wetter = await Licht.damals(s.lat, s.lon, f.t); neu ||= !!f.wetter; } catch { break; }
  if (neu && spots.includes(s)) { await sichere(s); zeigeSpots(); if (sicht.o === s && !$("#blatt").contains(document.activeElement)) zeigeOrt(s, sicht.ms, Blatt.rast); else if (sicht.art === "start" && !document.activeElement?.matches("input")) start(); }
}
// Ein Foto gehört zum Spot, wenn es höchstens 35 m daneben entstanden ist. Sonst wird es ein neuer.
async function lege(f, zu) {
  const id = neueId(), foto = { id, t: f.t, ...(f.kurs != null && { kurs: f.kurs }), ...(f.mm && { mm: f.mm }) };
  const s = zu || (f.lat != null && spots.filter(x => x.lat != null && weit(x.lat, x.lon, f.lat, f.lon) < 35).sort((a, b) => weit(a.lat, a.lon, f.lat, f.lon) - weit(b.lat, b.lon, f.lat, f.lon))[0]) || null;
  const ziel = s || leererSpot({ lat: f.lat ?? null, lon: f.lon ?? null }), kopie = { ...ziel, fotos: [...ziel.fotos, foto] };
  if (kopie.kurs == null && f.kurs != null) kopie.kurs = f.kurs; if (kopie.lat == null && f.lat != null) { kopie.lat = f.lat; kopie.lon = f.lon; }
  await DB.ablegen(rein(kopie), [[id, { gross: f.gross, klein: f.klein }]]); Object.assign(ziel, kopie); if (!s) spots.push(ziel); navigator.storage?.persist?.(); zeigeSpots(); nachtragen(ziel); return { s: ziel, neu: !s };
}
async function importiere(dateien, zu) {
  const l = [...dateien]; if (!l.length) return; melde(l.length > 1 ? `${l.length} Fotos werden gelesen…` : "Foto wird gelesen…"); const neu = new Set(), dazu = new Set(), ohne = []; let schief = 0, voll = false;
  for (const d of l) { let gelesen = false; try { const q = await Foto.datei(d); gelesen = true; const r = await lege(q, zu); (r.neu ? neu : neu.has(r.s) ? neu : dazu).add(r.s); if (r.s.lat == null && !ohne.includes(r.s)) ohne.push(r.s); } catch (f) { console.warn(f); schief++; voll ||= gelesen; } }
  const alle = [...neu, ...dazu]; if (!alle.length) return melde(voll ? "Das Foto ließ sich nicht sichern. Im privaten Modus geht das nicht, sonst ist der Speicher voll." : "Das Foto ließ sich nicht lesen. HEIC geht nur in Safari, JPEG überall.");
  if (ohne.length) { melde(ohne.length === 1 ? "Im Foto steckt kein Standort. Setz den Ort selbst." : `${ohne.length} Fotos ohne Standort. Setz die Orte selbst.`); return setzen(ohne[0], ohne.slice(1)); }
  const n = neu.size; melde(schief ? schief === 1 ? "Ein Foto ließ sich nicht lesen" : `${schief} Fotos ließen sich nicht lesen` : zu ? "Foto hinzugefügt" : n && dazu.size ? `${n} neue Spots, ${dazu.size} ergänzt` : n > 1 ? `${n} neue Spots gefunden` : n ? "Ort gefunden" : `Gehört zu ${nameVon(alle[0])}`);
  if (alle.length === 1) zeigeOrt(alle[0]); else { start(1); const b = new maplibregl.LngLatBounds(); alle.forEach(s => b.extend([s.lon, s.lat])); if (kartenDa) karte.fitBounds(b, { padding: 36, maxZoom: 15 }); }
}
const neueStelle = (lat, lon) => { const o = { id: "m" + lat.toFixed(5) + lon.toFixed(5), n: "", lat, lon, g: 0 }; zeigeOrt(o); Licht.hole(`https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&lang=de`).then(j => { const p = j.features[0]?.properties; if (p && sicht.o === o) { o.n = p.name || [p.street, p.housenumber].filter(Boolean).join(" "); o.adr = [p.name && p.street, p.district, p.city].filter(Boolean).join(", "); zeigeOrt(o, sicht.ms, Blatt.rast); } }).catch(() => {}); };
async function merke(o) {
  const s = leererSpot({ name: o.n || "", adr: o.id[0] === "m" || o.id[0] === "p" ? o.adr || "" : "", lat: o.lat, lon: o.lon, kurs: o.k ?? null, ...(/^[nwr]\d/.test(o.id) && { quelle: o.id, a: o.a }) });
  try { await DB.spot(s); } catch (f) { return fehler("Das ließ sich nicht sichern. Ist der Speicher voll?", f); } spots.push(s); zeigeEmpf(); nachtragen(s); melde("Gemerkt"); zeigeOrt(s, sicht.ms, Blatt.rast);
}
function loesche(s) {
  spots = spots.filter(x => x !== s); zeigeEmpf(); start(1); zeigeSpots(); let zurueck = false; melde("Spot gelöscht", "Rückgängig", () => { zurueck = true; spots.push(s); zeigeEmpf(); zeigeOrt(s); });
  setTimeout(() => { if (!zurueck) DB.loesche(s).catch(f => fehler("Löschen hat nicht geklappt", f)); }, 7200);
}
function setzen(s, rest = []) {
  setzeSicht({ art: "setzen", o: s || null, rest }, `<div class="kopfort">${s?.fotos[0] ? `<img class="setzbild" data-bild="${esc(s.fotos[0].id)}" alt="" width="64" height="64">` : ""}<div><h1>Wo ist das?</h1><p class="leise">Schieb die Karte unter die Nadel.</p></div></div>`, `<div class="tasten"><button class="taste" data-abbruch>Abbrechen</button><button class="taste haupt" data-hier>Hier sichern</button></div>${s?.fotos[0] && s.lat == null ? `<p class="leise">Tipp fürs nächste Mal: Beim Auswählen der Fotos muss unten stehen, dass der Standort enthalten ist. Sonst auf die drei Punkte tippen und ihn einschalten.</p>` : ""}`, 1);
  if (s?.lat != null) flieg(s, 16); stelleKreuz();
}
function stelleKreuz() { if (!kartenDa) return; const p = karte.project(karte.getCenter()); $("#kreuz").style.left = p.x + "px"; $("#kreuz").style.top = p.y + "px"; }

// ---------- Kamera ----------
let strom, lage, versatz = null, kameraOrt = null, kameraWacht, letzter;
const n360 = x => ((x % 360) + 360) % 360;
function lageNeu(e) {
  if (e.alpha == null || e.webkitCompassHeading == null) return; const r = Math.PI / 180, a = e.alpha * r, b = e.beta * r, g = e.gamma * r;
  // Flach gehalten stimmt der Kompass sicher. Daraus folgt der Nordversatz, der auch aufrecht gilt.
  if (Math.abs(e.beta) < 30 && Math.abs(e.gamma) < 30) versatz = n360(e.webkitCompassHeading + e.alpha);
  const ost = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g)), nord = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  lage = Math.round(versatz != null ? n360(Math.atan2(ost, nord) / r + versatz) : e.webkitCompassHeading) % 360; $("#s-blick").textContent = "Blick " + richtung(lage);
}
async function kamera() {
  schliesseMenue(); $("#sucher").hidden = false; $("#s-tags").hidden = $("#s-letztes").hidden = true; $("#s-blick").textContent = ""; letzter = null; lage = null; kameraOrt = ich && ichWacht != null && ichZeit ? { lat: ich[0], lon: ich[1] } : null;
  // Die Kompassfreigabe muss direkt am Tipp hängen, sonst lehnt iOS sie ab.
  const D = window.DeviceOrientationEvent; (D?.requestPermission ? D.requestPermission().catch(() => "") : Promise.resolve("granted")).then(x => x === "granted" && !$("#sucher").hidden && addEventListener("deviceorientation", lageNeu));
  kameraWacht = navigator.geolocation?.watchPosition(p => { kameraOrt = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now(), genau: p.coords.accuracy }; }, () => {}, { enableHighAccuracy: true, maximumAge: 15000 });
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } } }); if ($("#sucher").hidden) return s.getTracks().forEach(t => t.stop()); strom = s; $("#sucher video").srcObject = s; await $("#sucher video").play(); }
  catch (f) { if (!$("#sucher").hidden) { kameraZu(); fehler(f.name === "NotAllowedError" ? "Die Kamera ist nicht erlaubt. Schalte sie in den iPhone-Einstellungen für 228SPOT ein." : "Die Kamera startet gerade nicht.", f); } }
}
function kameraZu() { strom?.getTracks().forEach(t => t.stop()); strom = null; $("#sucher video").srcObject = null; $("#sucher").hidden = true; removeEventListener("deviceorientation", lageNeu); if (kameraWacht != null) navigator.geolocation.clearWatch(kameraWacht); kameraWacht = null; }
async function ausloesen() {
  const v = $("#sucher video"), k = $("#s-aus"); if (!v.videoWidth || k.disabled) return; k.disabled = true;
  try {
    const f = await Foto.fassungen(v, v.videoWidth, v.videoHeight); v.animate?.([{ opacity: .2 }, { opacity: 1 }], 220); const { s } = await lege({ ...f, t: Date.now(), ...(kameraOrt && { lat: kameraOrt.lat, lon: kameraOrt.lon }), ...(lage != null && { kurs: lage }) }); letzter = s;
    $("#s-letztes").src = await bild(s.fotos.at(-1).id); $("#s-letztes").hidden = false; maleTags(); melde(s.lat == null ? "Gesichert, Standort wird nachgetragen" : "Gesichert");
    // Kommt der Standort erst nach dem Auslösen, wird er ergänzt.
    if (s.lat == null) for (let i = 0; i < 40 && s.lat == null; i++) { await new Promise(r => setTimeout(r, 500)); if (i === 0) k.disabled = false; if (kameraOrt) { s.lat = kameraOrt.lat; s.lon = kameraOrt.lon; await sichere(s); zeigeSpots(); nachtragen(s); } if ($("#sucher").hidden) break; }
  } catch (f) { fehler("Das Foto ließ sich nicht sichern. Ist der Speicher voll?", f); } k.disabled = false;
}
function maleTags() { const t = $("#s-tags"); if (!letzter) return; t.hidden = false; t.innerHTML = [...ZEITEN.map(x => ["z", x, letzter.zeiten]), ...WETTER.map(x => ["w", x, letzter.wetter])].map(([a, x, l]) => `<button class="chip" data-t${a}="${x}" aria-pressed="${l.includes(x)}">${x}</button>`).join(""); }
const schalte = (l, x) => l.includes(x) ? l.filter(y => y !== x) : [...l, x];

// ---------- Sicherung: Kennung, Länge, Verzeichnis, dann die Bilder ----------
async function exportiere() {
  if (!spots.length) return melde("Es gibt noch keine Spots zum Sichern"); melde("Sicherung wird gebaut…"); const teile = [], v = { fassung: 1, spots: spots.map(rein), bilder: [] };
  for (const s of spots) for (const f of s.fotos) { const b = await DB.bild(f.id); if (b) { v.bilder.push([f.id, b.gross.size, b.klein.size]); teile.push(b.gross, b.klein); } }
  const j = new TextEncoder().encode(JSON.stringify(v)), k = new Uint8Array(12); k.set(new TextEncoder().encode("228SPOT1")); new DataView(k.buffer).setUint32(8, j.length); const d = new File([k, j, ...teile], `228SPOT ${new Date().toISOString().slice(0, 10)}.228spot`, { type: "application/octet-stream" });
  const laden = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(d); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  if (navigator.canShare?.({ files: [d] }) && !breit.matches) melde("Sicherung ist fertig", "Teilen", () => navigator.share({ files: [d] }).catch(f => f.name !== "AbortError" && laden())); else { laden(); melde("Sicherung geladen"); }
}
async function ladeSicherung(d) {
  try {
    const k = await d.slice(0, 12).arrayBuffer(); if (new TextDecoder().decode(k.slice(0, 8)) !== "228SPOT1") throw new Error("Kennung"); const n = new DataView(k).getUint32(8), v = JSON.parse(await d.slice(12, 12 + n).text()); let o = 12 + n; const b = new Map();
    for (const [id, g, kl] of v.bilder) { if (o + g + kl > d.size) throw new Error("unvollständig"); b.set(id, { gross: d.slice(o, o + g, "image/jpeg"), klein: d.slice(o + g, o + g + kl, "image/jpeg") }); o += g + kl; }
    const text = (x, l = 300) => String(x ?? "").slice(0, l), zahl = x => Number.isFinite(x) ? x : null; let neu = 0;
    for (const r of v.spots) { if (spots.some(s => s.id === r.id)) continue; const s = leererSpot({ id: text(r.id, 40), name: text(r.name), adr: text(r.adr), lat: zahl(r.lat), lon: zahl(r.lon), kurs: zahl(r.kurs), zeiten: ZEITEN.filter(t => r.zeiten?.includes(t)), wetter: WETTER.filter(t => r.wetter?.includes(t)), notiz: text(r.notiz, 5000), gedreht: zahl(r.gedreht), erstellt: zahl(r.erstellt) || Date.now(), ...(r.quelle && { quelle: text(r.quelle, 30) }), ...(KAT[r.a] && { a: r.a }), fotos: (r.fotos || []).filter(f => b.has(f.id)) });
      const bilder = []; for (const f of s.fotos) { const x = b.get(f.id); bilder.push([f.id, { gross: new Blob([await x.gross.arrayBuffer()], { type: "image/jpeg" }), klein: new Blob([await x.klein.arrayBuffer()], { type: "image/jpeg" }) }]); } await DB.ablegen(s, bilder); spots.push(s); neu++; }
    zeigeSpots(); zeigeEmpf(); start(1); melde(neu ? `${neu} ${neu === 1 ? "Spot" : "Spots"} geladen` : "Alle Spots aus dieser Sicherung sind schon da");
  } catch (f) { fehler("Das ist keine vollständige 228SPOT-Sicherung", f); }
}

// ---------- Standort, Wetter, Bedienung ----------
function orte(zeigen) {
  if (!navigator.geolocation) return melde("Dieses Gerät gibt keinen Standort her"); if (ich && zeigen) flieg({ lat: ich[0], lon: ich[1] }, 14.5); if (ichWacht != null) return; let erst = true;
  ichWacht = navigator.geolocation.watchPosition(p => {
    const neu = [p.coords.latitude, p.coords.longitude], weg = !ich || weit(...ich, ...neu) > 400; ich = neu; ichZeit = Date.now(); $("#t-ort").setAttribute("aria-pressed", "true"); DB.setze("ortOk", true).catch(() => {});
    if (kartenDa) { if (!ichMarke) { const e = document.createElement("div"); e.className = "ich"; ichMarke = new maplibregl.Marker({ element: e }).setLngLat([neu[1], neu[0]]).addTo(karte); } ichMarke.setLngLat([neu[1], neu[0]]); }
    if (erst && zeigen) flieg({ lat: neu[0], lon: neu[1] }, 14); erst = false; if (weg) { empf.forEach(o => delete o._min); spots.forEach(o => delete o._min); himmel().then(() => sicht.art === "start" && !document.activeElement?.matches("#suche") && maleVorschlag()); }
  }, f => { navigator.geolocation.clearWatch(ichWacht); ichWacht = null; if (zeigen) melde(f.code === 1 ? "Standort ist nicht erlaubt. Schalte ihn in den Einstellungen für 228SPOT ein." : "Der Standort ist gerade nicht zu finden"); if (f.code === 1) DB.setze("ortOk", false).catch(() => {}); }, { enableHighAccuracy: true, maximumAge: 30000 });
}
async function himmel() {
  wetter = await Licht.wetter(...hier()); const x = Licht.bei(wetter, Date.now()), f = [0, 1].flatMap(n => Licht.fenster(Licht.tagPlus(n), ...hier())).find(z => z.bis > Date.now()), h = $("#himmel");
  h.innerHTML = `${sy(x && x.art !== "Sonne" ? "wolke" : "sonne")}${x ? `<span>${x.grad}°</span>` : ""}${f ? `<span>${Licht.WORT[f.art]} ${f.von <= Date.now() ? "bis " + uhr(f.bis) : uhr(f.von)}</span>` : ""}`; h.hidden = false;
}
function schliesseMenue() { $("#plusmenue").hidden = true; $("#plus")?.setAttribute("aria-expanded", "false"); }
function bedienung() {
  $("#t-ebene").innerHTML = sy("karten"); $("#t-ort").innerHTML = sy("pfeil"); $("#m-kamera").innerHTML = sy("kamera") + "Ort fotografieren"; $("#m-foto").innerHTML = sy("galerie") + "Fotos hochladen"; $("#m-karte").innerHTML = sy("ort") + "Auf der Karte setzen"; $("#s-zu").innerHTML = $("#gross button").innerHTML = sy("zu");
  $("#t-ort").onclick = () => orte(true); $("#himmel").onclick = () => start(1); $("#gebiet").onclick = ladeGebiet;
  $("#t-3d").onclick = e => { const an = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", an); karte.easeTo({ pitch: an ? 58 : 0, bearing: an ? karte.getBearing() : 0, zoom: an ? Math.max(karte.getZoom(), 15.2) : karte.getZoom(), duration: 900 }); };
  $("#t-ebene").onclick = e => { if (!kartenDa) return; const an = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", an); karte.setLayoutProperty("luft", "visibility", an ? "visible" : "none"); karte.setLayoutProperty("building-3d", "visibility", an ? "none" : "visible"); const c = karte.getCenter(); if (an && (c.lat < 49.35 || c.lat > 51.7 || c.lng < 7.7 || c.lng > 10.3)) melde("Luftbilder gibt es hier nur für Hessen"); };
  $("#m-kamera").onclick = kamera; $("#m-foto").onclick = () => { schliesseMenue(); $("#datei").click(); }; $("#m-foto").onkeydown = e => (e.key === "Enter" || e.key === " ") && $("#m-foto").click(); $("#m-karte").onclick = () => { schliesseMenue(); setzen(null); };
  $("#datei").onchange = e => { importiere(e.target.files).finally(() => e.target.value = ""); }; $("#datei-dazu").onchange = e => { const o = sicht.o; if (o?.eigen) importiere(e.target.files, o).finally(() => e.target.value = ""); }; $("#datei-sicherung").onchange = e => { const d = e.target.files[0]; if (d) ladeSicherung(d).finally(() => e.target.value = ""); };
  $("#s-zu").onclick = () => { const s = letzter; kameraZu(); if (s) s.lat == null ? setzen(s) : zeigeOrt(s); }; $("#s-aus").onclick = ausloesen; $("#gross button").onclick = () => { $("#gross").hidden = true; URL.revokeObjectURL($("#gross img").src); };
  $("#s-tags").onclick = e => { const b = e.target.closest("button"); if (!b || !letzter) return; if (b.dataset.tz) letzter.zeiten = schalte(letzter.zeiten, b.dataset.tz); else letzter.wetter = schalte(letzter.wetter, b.dataset.tw); sichere(letzter); maleTags(); };
  addEventListener("pointerdown", e => { if (!$("#plusmenue").hidden && !e.target.closest("#plusmenue,#plus")) schliesseMenue(); });
  addEventListener("keydown", e => { if (e.key !== "Escape") return; if (!$("#gross").hidden) $("#gross button").click(); else if (!$("#sucher").hidden) $("#s-zu").click(); else if (!$("#plusmenue").hidden) schliesseMenue(); else if (sicht.art === "setzen") $("[data-abbruch]").click(); else if (sicht.art !== "start") start(1); });
  const B = $("#blatt");
  B.addEventListener("focusin", e => { if (e.target.id === "suche" && sicht.art !== "suche") { const t = e.target.value; setzeSicht({ art: "suche" }, suchkopf(t, true), "", 2); $("#suche").focus(); suche(t); } else if (e.target.matches("#name,#notiz")) Blatt.geh(2); });
  B.addEventListener("input", e => {
    const o = sicht.o, t = e.target; if (t.id === "suche") return suche(t.value); if (t.id === "zeit") { const d = new Date(sicht.ms); d.setHours(0, +t.value, 0, 0); sicht.ms = +d; return maleLicht(); }
    if (!o?.eigen) return; if (t.id === "name") o.name = t.value; if (t.id === "notiz") o.notiz = t.value; if (t.id === "blick") { o.kurs = +t.value; $("#blicktext").textContent = richtung(o.kurs); maleLicht(); } clearTimeout(o._u); const u = setTimeout(() => sichere(o), 350); Object.defineProperty(o, "_u", { value: u, configurable: true, enumerable: false, writable: true });
  });
  B.addEventListener("click", async e => {
    const b = e.target.closest("button,[data-ort]"); if (!b) return; const d = b.dataset, o = sicht.o;
    if (b.id === "plus") { const m = $("#plusmenue"), zu = !m.hidden; if (zu) return schliesseMenue(); const r = b.getBoundingClientRect(); m.style.bottom = innerHeight - r.top + 10 + "px"; m.hidden = false; b.setAttribute("aria-expanded", "true"); return; }
    if ("zu" in d) return start(1); if (d.raum) { zeitraum = d.raum; B.querySelectorAll("[data-raum]").forEach(x => x.setAttribute("aria-pressed", x === b)); return maleVorschlag(); }
    if (d.ort) { const x = spots.find(s => s.id === d.ort) || empf.find(s => s.id === d.ort) || treffer.find(s => s.id === d.ort); return x && (x.eigen && x.lat == null ? setzen(x) : zeigeOrt(x, +d.ms || undefined)); }
    if (d.kat) return zeigeListe(d.kat); if ("alle" in d) return zeigeListe("meine"); if ("nur" in d) { zeigeListe.nur = d.nur; return zeigeListe("meine", Blatt.rast); } if ("einst" in d) return einstellungen(); if ("export" in d) return exportiere().catch(f => fehler("Die Sicherung ließ sich nicht bauen", f)); if ("import" in d) return $("#datei-sicherung").click();
    if (d.mittel) { mittel = d.mittel; DB.setze("mittel", mittel).catch(() => {}); [...empf, ...spots].forEach(x => delete x._min); return einstellungen(); }
    if (d.tag) { const t = new Date(sicht.ms); t.setDate(t.getDate() + +d.tag); sicht.ms = +t; return maleLicht(); } if (d.zeit) { sicht.ms = +d.zeit; return maleLicht(); }
    if ("merken" in d) return merke(o); if ("loeschen" in d) return loesche(o); if ("setzen" in d) return setzen(o); if (d.gross) { $("#gross img").src = await bild(d.gross, "gross"); $("#gross").hidden = false; return; }
    if ("gedreht" in d) { o.gedreht = o.gedreht ? null : Date.now(); b.setAttribute("aria-pressed", !!o.gedreht); zeigeSpots(); melde(o.gedreht ? "Als gedreht markiert" : "Wieder offen"); return sichere(o); }
    if (d.tz || d.tw) { if (d.tz) o.zeiten = schalte(o.zeiten, d.tz); else o.wetter = schalte(o.wetter, d.tw); b.setAttribute("aria-pressed", (d.tz ? o.zeiten : o.wetter).includes(d.tz || d.tw)); return sichere(o); }
    if ("abbruch" in d) return o?.lat != null ? zeigeOrt(o) : start(1);
    if ("hier" in d) { const c = karte.getCenter(); if (!o) return merke({ id: "m", n: "", lat: c.lat, lon: c.lng }); const rest = sicht.rest; Object.assign(o, { lat: c.lat, lon: c.lng, adr: "" }); delete o._min; await sichere(o); zeigeSpots(); nachtragen(o); return rest.length ? setzen(rest[0], rest.slice(1)) : zeigeOrt(o); }
  });
  // Am Rechner: Fotos einfach auf die Karte ziehen.
  addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); const l = [...e.dataTransfer.files]; if (l[0]?.name.endsWith(".228spot")) ladeSicherung(l[0]); else importiere(l.filter(f => /^image\//.test(f.type) || /\.(heic|heif|jpe?g)$/i.test(f.name))); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { ichZeit = 0; if (strom) { kameraZu(); } } else { himmel().then(() => sicht.art === "start" && !document.activeElement?.matches("#suche") && maleVorschlag()); } });
  addEventListener("online", () => spots.forEach(nachtragen));
}

(async () => {
  bedienung(); Blatt.bau();
  try { spots = await DB.spots(); mittel = await DB.wert("mittel") || "rad"; } catch (f) { fehler("Der Speicher ist nicht erreichbar. Im privaten Modus kann 228SPOT nichts sichern.", f); }
  start(1);
  try { baueKarte(); karte.on("move", () => sicht.art === "setzen" && stelleKreuz()); } catch (f) { fehler("Die Karte lässt sich hier nicht zeichnen", f); }
  if (await DB.wert("ortOk").catch(() => false)) orte(false);
  fetch("hessen.json").then(a => a.json()).then(j => { empf = j.orte; zeigeEmpf(); if (sicht.art === "start" && !document.activeElement?.matches("#suche")) maleVorschlag(); }).catch(f => console.warn("Orte:", f));
  himmel().then(() => sicht.art === "start" && !document.activeElement?.matches("#suche") && maleVorschlag()); setInterval(himmel, 3e5);
  spots.forEach(nachtragen); if (new URLSearchParams(location.search).get("start") === "kamera") kamera();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(f => console.warn("Offline:", f));
})();
