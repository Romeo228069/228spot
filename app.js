"use strict";
const $ = s => document.querySelector(s);
const app = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const wo = app ? "App" : "Browser";
let E = {}; // alle Ergebnisse
let bereit; // Laden des Speichers

const zeige = (karte, text, art = "") => { const o = $(`#k-${karte} > output`); o.textContent = text; o.className = art; };
const sek = ms => (ms / 1000).toFixed(1).replace(".", ",") + " s";
const merke = async (k, v) => { E[k] = v; bericht(); try { await DB.setze("ergebnis", E); } catch (f) { zeige("ergebnis", "Speichern fehlgeschlagen: " + f, "schlecht"); } };
const fehlertext = f => f?.name === "NotAllowedError" ? "Nicht erlaubt" : f?.name && f.name !== "Error" ? `${f.name}: ${f.message}` : String(f?.message || f);

function bericht() {
  const iOS = navigator.userAgent.match(/(?:OS|Version)[ /]([\d_.]+)/g)?.join(", ") || "unbekannt";
  const z = [`228SPOT Test, ${wo}`, `System: ${iOS}`, `Starts: ${E.starts || 1}`];
  for (const [k, n] of [["speicher", "Dauerspeicher"], ["kameraErst", "Kamera, erster Start"], ["kameraWieder", "Kamera, Neustart"], ["kameraFrage", "Kamera fragt erneut"],
    ["fotoHoch", "Foto hoch"], ["fotoQuer", "Foto quer"], ["kompassAuto", "Kompass ohne Tipp"], ["kompass", "Kompass"], ["standort", "Standort"],
    ["offlineStart", "Start ohne Netz"], ["offlineFoto", "Foto ohne Netz"], ["push", "Mitteilung erlaubt"], ["pushDa", "Mitteilung angekommen"],
    ["knopfLink", "Kurzbefehl, gemessen"], ["knopfWo", "Kurzbefehl, gesehen"], ["appOeffnen", "Aktion App öffnen"]])
    z.push(`${n}: ${E[k] ?? "offen"}`);
  $("#bericht").textContent = z.join("\n");
}

async function kopiere(text, karte) {
  try { await navigator.clipboard.writeText(text); zeige(karte, "Kopiert.", "gut"); }
  catch { zeige(karte, text); }
}

// Kamera
let strom, kameraLaeuft = false;
async function kamera(auto) {
  if (kameraLaeuft) return;
  kameraLaeuft = true;
  const t0 = performance.now(), v = $("video");
  $("#kamera-an").disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Kamera gibt es hier nicht");
    strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } } });
    strom.getVideoTracks()[0].addEventListener("ended", kameraAus);
    v.srcObject = strom;
    $(".bild").hidden = false; $("#kamera-an").hidden = true;
    await v.play();
    await new Promise(ok => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(ok) : setTimeout(ok, 50));
    const text = `Bild nach ${sek(performance.now() - (auto ? 0 : t0))}, ${v.videoWidth} × ${v.videoHeight}`;
    zeige("kamera", text, "gut");
    if (auto) { await merke("kameraWieder", text); $("#frage-kamera").hidden = false; }
    else if (!E.kameraErst) await merke("kameraErst", text);
  } catch (f) {
    kameraAus(); zeige("kamera", fehlertext(f), "schlecht");
    await merke(auto ? "kameraWieder" : "kameraErst", fehlertext(f));
  }
}
function kameraAus() {
  strom?.getTracks().forEach(t => t.stop()); strom = null; kameraLaeuft = false;
  $(".bild").hidden = true; const k = $("#kamera-an"); k.hidden = false; k.disabled = false;
}
async function netzDa() {
  if (!navigator.onLine) return false;
  const h = new AbortController(), u = setTimeout(() => h.abort(), 5000);
  try { return (await fetch("manifest.webmanifest?netzprobe=" + Date.now(), { cache: "no-store", signal: h.signal })).ok; }
  catch { return false; } finally { clearTimeout(u); }
}
async function ausloesen() {
  const v = $("video"), t0 = performance.now();
  if (!v.videoWidth) return;
  try {
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", .9));
    if (!b) throw new Error("Kein Bild erhalten");
    await DB.foto(b);
    const text = `${c.width} × ${c.height}, ${(b.size / 1e6).toFixed(1).replace(".", ",")} MB, gesichert in ${sek(performance.now() - t0)}`;
    zeige("kamera", `Foto ${await DB.fotoZahl()}: ${text}`, "gut");
    await merke(c.width > c.height ? "fotoQuer" : "fotoHoch", text);
    if (!await netzDa()) { await merke("offlineFoto", "gesichert"); zeige("offline", "Ohne Netz gestartet und Foto gesichert.", "gut"); }
  } catch (f) { zeige("kamera", fehlertext(f), "schlecht"); }
}

// Kompass. webkitCompassHeading gilt für das flach gehaltene Gerät. Die Richtung der
// Kamera folgt aus der Lage, der Nordversatz wird gelernt, solange das iPhone flach liegt.
let lage, versatz = null, schritt = 0, flach, horcht = false;
const rund = g => ((g % 360) + 360) % 360;
const abstand = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function kamerarichtung(al, be, ga, nord) {
  const r = Math.PI / 180, a = al * r, b = be * r, g = ga * r;
  const ost = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const n = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  return rund(Math.atan2(ost, n) / r + nord);
}
function lageNeu(e) {
  if (e.alpha == null || e.webkitCompassHeading == null) return;
  lage = { a: e.alpha, b: e.beta, g: e.gamma, roh: e.webkitCompassHeading, genau: e.webkitCompassAccuracy };
  if (Math.abs(lage.b) < 30 && Math.abs(lage.g) < 30) versatz = rund(lage.roh + lage.a);
  $(".grad").hidden = false;
  $("#grad").textContent = Math.round(Math.abs(lage.b) > 50 && versatz != null ? kamerarichtung(lage.a, lage.b, lage.g, versatz) : lage.roh);
}
function horche() { if (!horcht) { horcht = true; addEventListener("deviceorientation", lageNeu); } }
async function kompass() {
  const k = $("#kompass-an"), t = $("#kompass-text");
  if (schritt === 0) {
    try {
      if (typeof DeviceOrientationEvent === "undefined") throw new Error("Kein Lagesensor");
      if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== "granted") throw new Error("Nicht erlaubt");
      horche(); await new Promise(ok => setTimeout(ok, 1200));
      if (!lage) throw new Error("Keine Kompasswerte");
      schritt = 1; t.textContent = "Leg das iPhone flach auf die Hand. Die Oberkante zeigt auf ein Ziel, zum Beispiel ein Fenster."; k.textContent = "Flach gemessen"; zeige("kompass", "");
    } catch (f) { zeige("kompass", fehlertext(f), "schlecht"); await merke("kompass", fehlertext(f)); }
  } else if (schritt === 1) {
    if (Math.abs(lage.b) > 25 || Math.abs(lage.g) > 25) return zeige("kompass", "Noch nicht flach genug.", "schlecht");
    flach = lage.roh; schritt = 2; zeige("kompass", "");
    t.textContent = "Jetzt aufrichten wie beim Fotografieren. Die Kamera zeigt auf dasselbe Ziel."; k.textContent = "Aufrecht gemessen";
  } else {
    if (Math.abs(lage.b) < 60) return zeige("kompass", "Noch nicht aufrecht genug.", "schlecht");
    const ber = kamerarichtung(lage.a, lage.b, lage.g, versatz);
    const text = `flach ${Math.round(flach)}°, aufrecht roh ${Math.round(lage.roh)}° (${Math.round(abstand(flach, lage.roh))}° daneben), berechnet ${Math.round(ber)}° (${Math.round(abstand(flach, ber))}° daneben), Genauigkeit ${Math.round(lage.genau)}°`;
    zeige("kompass", text, "gut"); await merke("kompass", text);
    schritt = 1; t.textContent = "Für eine zweite Messung wieder flach halten und auf ein Ziel zeigen."; k.textContent = "Flach gemessen";
  }
}

// Standort
function standort() {
  const t0 = performance.now(), k = $("#standort-an");
  if (!navigator.geolocation) return zeige("standort", "Standort gibt es hier nicht", "schlecht");
  k.disabled = true; zeige("standort", "Messe …");
  const fertig = (text, art) => { k.disabled = false; zeige("standort", text, art); merke("standort", text); };
  navigator.geolocation.getCurrentPosition(
    p => fertig(`nach ${sek(performance.now() - t0)} auf ${Math.round(p.coords.accuracy)} m genau`, "gut"),
    f => fertig(f.code === 1 ? "Nicht erlaubt" : f.code === 3 ? "Zeit abgelaufen" : "Nicht verfügbar", "schlecht"),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}

// Mitteilung
let anmeldung;
async function push() {
  try {
    if (!("PushManager" in window) || !("Notification" in window)) throw new Error(app ? "Wird nicht unterstützt" : "Geht erst über das Symbol auf dem Home-Bildschirm");
    if (await Notification.requestPermission() !== "granted") throw new Error("Nicht erlaubt");
    const reg = await navigator.serviceWorker.ready;
    const roh = atob(PUSH_SCHLUESSEL.replace(/-/g, "+").replace(/_/g, "/"));
    anmeldung = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(roh, c => c.charCodeAt(0)) });
    $("#push-kopie").hidden = false; $("#push-an").hidden = true;
    zeige("mitteilung", "Erlaubt. Jetzt die Anmeldung kopieren.", "gut"); await merke("push", "ja");
  } catch (f) { zeige("mitteilung", fehlertext(f), "schlecht"); await merke("push", fehlertext(f)); }
}
async function pushStand() {
  const p = await DB.hole("push");
  if (p) {
    const text = `${new Date(p.zeit).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}, ${p.fotos} Fotos gelesen, ${p.wetter}`;
    zeige("mitteilung", "Angekommen: " + text, "gut"); if (E.pushDa !== text) await merke("pushDa", text);
  }
}

// Fragen mit zwei Antworten
function frage(id, schluessel) {
  const kn = [...document.querySelectorAll(`#${id} button`)];
  const male = () => kn.forEach(b => b.setAttribute("aria-pressed", String(E[schluessel] === b.dataset.wert)));
  kn.forEach(b => b.addEventListener("click", async () => { await merke(schluessel, b.dataset.wert); male(); }));
  male();
}

$("#kamera-an").addEventListener("click", () => kamera(false));
$(".ausloeser").addEventListener("click", ausloesen);
$("#kompass-an").addEventListener("click", kompass);
$("#standort-an").addEventListener("click", standort);
$("#push-an").addEventListener("click", push);
$("#push-kopie").addEventListener("click", () => kopiere(JSON.stringify(anmeldung), "mitteilung"));
$("#link-kopie").addEventListener("click", () => kopiere(new URL("./?start=knopf", location.href).href, "knopf"));
$("#bericht-kopie").addEventListener("click", () => kopiere($("#bericht").textContent, "ergebnis"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (strom) kameraAus(); } else bereit?.then(pushStand).catch(() => {});
});

bereit = (async () => {
  E = await DB.hole("ergebnis") || {};
  await merke("starts", (E.starts || 0) + 1);
})();
(async () => {
  try { await bereit; } catch (f) { zeige("ergebnis", "Speicher nicht verfügbar: " + f, "schlecht"); }
  $("#stand").textContent = app ? "Geh die Karten von oben nach unten durch." : "Du bist gerade im Browser. Installiere 228SPOT zuerst.";
  zeige("installiert", app ? "Läuft als App vom Home-Bildschirm." : "", "gut");
  frage("frage-kamera", "kameraFrage"); frage("frage-knopf", "knopfWo"); frage("frage-appoeffnen", "appOeffnen");
  if (new URLSearchParams(location.search).get("start") === "knopf") {
    const text = app ? "Link ging in der App auf" : "Link ging im Browser auf, nicht in der App";
    zeige("knopf", text, app ? "gut" : "schlecht"); await merke("knopfLink", text);
  }
  if (E.kameraErst?.startsWith("Bild")) kamera(true);
  // Kommen Kompasswerte schon ohne Freigabe per Tipp?
  if (E.kompass?.startsWith("flach")) { horche(); setTimeout(() => merke("kompassAuto", lage ? "ja" : "nein, braucht wieder einen Tipp"), 2500); }
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
      if (!E.offlineStart) zeige("offline", "Bereit für den Flugmodus.");
      const reg = await navigator.serviceWorker.ready;
      anmeldung = await reg.pushManager?.getSubscription();
      if (anmeldung) { $("#push-kopie").hidden = false; $("#push-an").hidden = true; }
    } catch (f) { zeige("offline", fehlertext(f), "schlecht"); }
  } else zeige("offline", "Offline-Start wird hier nicht unterstützt", "schlecht");
  if (!await netzDa()) { await merke("offlineStart", "ja"); zeige("offline", "Ohne Netz gestartet. Jetzt ein Foto auslösen.", "gut"); }
  else if (E.offlineStart) zeige("offline", E.offlineFoto ? "Ohne Netz gestartet und Foto gesichert." : "Start ohne Netz geht. Das Foto ohne Netz fehlt noch.", E.offlineFoto ? "gut" : "");
  if (navigator.storage?.persist) await merke("speicher", await navigator.storage.persist() ? "ja" : "nein");
  await pushStand().catch(() => {});
})();
