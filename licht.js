"use strict";
// Sonnenstand nach NOAA, übertragen aus 228 SET, dazu Wetter und die Regeln, nach denen ein Ort passt.
const Licht = (() => {
  const R = Math.PI / 180, n360 = x => ((x % 360) + 360) % 360, MIN = 60000;
  const jh = ms => (ms / 864e5 + 2440587.5 - 2451545) / 36525;
  const laengeM = t => n360(280.46646 + t * (36000.76983 + t * 0.0003032));
  const anom = t => 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const om = t => (125.04 - 1934.136 * t) * R;
  const schiefe = t => 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om(t));
  const dekl = t => {
    const m = anom(t) * R;
    const c = Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
    return Math.asin(Math.sin(schiefe(t) * R) * Math.sin((laengeM(t) + c - 0.00569 - 0.00478 * Math.sin(om(t))) * R));
  };
  const gleichung = t => {
    const l = laengeM(t) * R, m = anom(t) * R, e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t), y = Math.tan(schiefe(t) * R / 2) ** 2;
    return 4 / R * (y * Math.sin(2 * l) - 2 * e * Math.sin(m) + 4 * e * y * Math.sin(m) * Math.cos(2 * l) - .5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * m));
  };
  function sonne(ms, lat, lon) {
    const t = jh(+ms), d = dekl(t), b = lat * R, w = (((+ms / MIN) % 1440 + gleichung(t) + 4 * lon) / 4 - 180) * R;
    const h = Math.asin(Math.max(-1, Math.min(1, Math.sin(b) * Math.sin(d) + Math.cos(b) * Math.cos(d) * Math.cos(w)))) / R;
    return { h, az: n360(Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(b) - Math.tan(d) * Math.cos(b)) / R + 180) };
  }
  // Wann die Sonne eine Höhe erreicht. Gerechnet ab Mitternacht Weltzeit desselben Kalendertags.
  function zeit(hoehe, tag, lat, lon, morgens) {
    const null0 = Date.UTC(tag.getFullYear(), tag.getMonth(), tag.getDate()); let ms = null0 + 432e5;
    for (let i = 0; i < 2; i++) {
      const t = jh(ms), d = dekl(t), b = lat * R, w = (Math.sin(hoehe * R) - Math.sin(b) * Math.sin(d)) / (Math.cos(b) * Math.cos(d));
      if (w < -1 || w > 1) return null;
      const g = Math.acos(w) / R;
      ms = null0 + (720 - 4 * (lon + (morgens ? g : -g)) - gleichung(t)) * MIN;
    }
    return ms;
  }
  const WORT = { blau: "Blaue Stunde", gold: "Golden Hour", tag: "Tageslicht", nacht: "Nacht" };
  const art = h => h < -6 ? "nacht" : h < -.833 ? "blau" : h < 6 ? "gold" : "tag";
  function fenster(tag, lat, lon) {
    const z = (h, m) => zeit(h, tag, lat, lon, m);
    return [["blau", z(-6, 1), z(-.833, 1)], ["gold", z(-.833, 1), z(6, 1)], ["gold", z(6, 0), z(-.833, 0)], ["blau", z(-.833, 0), z(-6, 0)]]
      .filter(f => f[1] && f[2]).map(([a, von, bis]) => ({ art: a, von, bis, mitte: (von + bis) / 2, morgens: new Date(von).getHours() < 12 }));
  }
  const tagPlus = (n, von = new Date()) => { const d = new Date(von); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };

  // Wetter von Open-Meteo, stündlich. Der letzte Stand bleibt für unterwegs gespeichert.
  const lager = new Map();
  async function hole(url, ms = 9000) {
    const h = new AbortController(), u = setTimeout(() => h.abort(), ms);
    try { const a = await fetch(url, { signal: h.signal }); if (!a.ok) throw new Error("Antwort " + a.status); return await a.json(); } finally { clearTimeout(u); }
  }
  const FELDER = "hourly=temperature_2m,cloud_cover,precipitation,weather_code&timeformat=unixtime&timezone=UTC";
  const runde = x => Math.round(x * 10) / 10;
  async function wetter(lat, lon) {
    const k = runde(lat) + "," + runde(lon), da = lager.get(k);
    if (da && Date.now() - da.geholt < 36e5) return da;
    try {
      const j = await hole(`https://api.open-meteo.com/v1/forecast?latitude=${runde(lat)}&longitude=${runde(lon)}&${FELDER}&forecast_days=9`);
      const w = { geholt: Date.now(), h: j.hourly }; lager.set(k, w); DB.setze("wetter:" + k, w).catch(() => {}); return w;
    } catch { const alt = da || await DB.wert("wetter:" + k).catch(() => null); if (alt) lager.set(k, alt); return alt || null; }
  }
  async function damals(lat, lon, ms) {
    const t = new Date(ms).toISOString().slice(0, 10), alt = Date.now() - ms > 85 * 864e5;
    const j = await hole(`https://${alt ? "archive-api" : "api"}.open-meteo.com/v1/${alt ? "archive" : "forecast"}?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&${FELDER}&start_date=${t}&end_date=${t}`);
    return bei({ h: j.hourly }, ms);
  }
  function bei(w, ms) {
    if (!w) return null;
    const i = Math.round((ms / 1000 - w.h.time[0]) / 3600), x = w.h;
    if (i < 0 || i >= x.time.length || x.cloud_cover[i] == null) return null;
    const c = x.weather_code[i], regen = x.precipitation[i] || 0, wolken = x.cloud_cover[i];
    const a = c === 45 || c === 48 ? "Nebel" : c >= 71 && c <= 77 || c === 85 || c === 86 ? "Schnee" : regen >= .1 || c >= 51 ? "Regen" : wolken < 40 ? "Sonne" : "Bewölkt";
    return { art: a, grad: Math.round(x.temperature_2m[i]), wolken, regen };
  }

  // Welche Art Ort zu welchem Licht passt, von 0 bis 1.
  const PASST = {
    aussicht: { gold: 1, blau: 1, tag: .45, nacht: .6 }, bruecke: { gold: .9, blau: 1, tag: .5, nacht: .8 }, wasser: { gold: 1, blau: .9, tag: .5, nacht: .2 },
    architektur: { gold: .8, blau: 1, tag: .6, nacht: .75 }, industrie: { gold: .9, blau: .95, tag: .65, nacht: .6 }, ruine: { gold: 1, blau: .7, tag: .65, nacht: .15 },
    kunst: { gold: .6, blau: .3, tag: 1, nacht: .3 }, parkdeck: { gold: .85, blau: .8, tag: .5, nacht: .55 }, tunnel: { gold: .3, blau: .4, tag: .5, nacht: .5 },
    treppe: { gold: .8, blau: .7, tag: .75, nacht: .6 }, natur: { gold: 1, blau: .4, tag: .65, nacht: .05 }
  };
  const ZEITWORT = { gold: "Golden Hour", blau: "Blaue Stunde", nacht: "Nacht" };
  const dreh = (az, kurs) => ((az - kurs + 540) % 360) - 180;
  const seite = (az, kurs) => { const d = dreh(az, kurs), b = Math.abs(d); return b < 40 ? "Gegenlicht" : b > 140 ? "Sonne im Rücken" : d > 0 ? "Sonne von rechts" : "Sonne von links"; };
  // 100 Punkte: Zeit 30, Sonne zur Blickrichtung 25, Wetter 20, Weg 15, Vorrang 10.
  function werte(o, ms, w, min) {
    const s = sonne(ms, o.lat, o.lon), a = art(s.h), x = bei(w, ms), std = new Date(ms).getHours(); let p = 0;
    if (o.eigen) {
      const passend = a === "tag" ? (std < 11 ? "Morgen" : "Mittag") : ZEITWORT[a];
      p += !o.zeiten.length ? 17 : o.zeiten.includes(passend) || (o.zeiten.includes("Morgen") && std < 11 && a !== "nacht") ? 30 : 4;
    } else p += 30 * PASST[o.a][a];
    const b = o.kurs != null && s.h > -1 ? Math.abs(dreh(s.az, o.kurs)) : null;
    p += b == null ? 13 : b > 40 && b < 140 ? 25 : b <= 40 ? (a === "gold" ? 21 : 9) : 14;
    if (!x) p += 10;
    else if (o.eigen && o.wetter.length) p += o.wetter.includes(x.art) ? 20 : 4;
    else if (o.a === "tunnel" || o.a === "parkdeck") p += x.art === "Regen" ? 20 : 12;
    else if (x.art === "Regen") p += 2;
    else if (x.art === "Nebel") p += /natur|wasser|ruine|bruecke/.test(o.a || "") ? 20 : 8;
    else if (a === "gold") p += 20 - x.wolken * .16;
    else if (a === "tag") p += o.a === "kunst" ? 8 + x.wolken * .12 : 16 - x.wolken * .05;
    else p += 16 - x.wolken * .06;
    p += min == null ? 7 : 15 * Math.max(0, 1 - min / 60);
    p += !o.eigen ? Math.min(10, o.g * 2 + (o.f ? 3 : 0)) : !o.gedreht ? 10 : Math.min(8, (Date.now() - o.gedreht) / 864e5 / 15);
    return { punkte: Math.round(p), art: a, sonne: s, wetter: x };
  }
  return { sonne, zeit, fenster, art, WORT, tagPlus, wetter, damals, bei, werte, seite, hole };
})();
if (typeof module !== "undefined") module.exports = Licht;
