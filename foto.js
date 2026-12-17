"use strict";
// Liest Ort, Blickrichtung, Zeit und Brennweite aus einem Foto (JPEG oder HEIC) und verkleinert es.
const Foto = (() => {
  function exif(puffer) {
    const b = new Uint8Array(puffer), v = new DataView(puffer); let s = -1;
    for (let i = 0; i < b.length - 14; i++)
      if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && !b[i + 4] && !b[i + 5] &&
        ((b[i + 6] === 0x49 && b[i + 7] === 0x49 && b[i + 8] === 42) || (b[i + 6] === 0x4d && b[i + 7] === 0x4d && b[i + 9] === 42))) { s = i + 6; break; }
    if (s < 0) return {};
    const le = b[s] === 0x49, u16 = o => v.getUint16(s + o, le), u32 = o => v.getUint32(s + o, le);
    const GR = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8];
    const lies = ifd => {
      const m = {}; if (!ifd) return m;
      for (let i = 0, n = u16(ifd); i < n; i++) {
        const e = ifd + 2 + i * 12, typ = u16(e + 2), z = u32(e + 4), gr = (GR[typ] || 1) * z; if (gr > 65536) continue;
        const o = gr > 4 ? u32(e + 8) : e + 8, w = [];
        if (typ === 2) { let t = ""; for (let k = 0; k < z && b[s + o + k]; k++) t += String.fromCharCode(b[s + o + k]); m[u16(e)] = t; continue; }
        for (let k = 0; k < Math.min(z, 8); k++) w.push(typ === 3 ? u16(o + k * 2) : typ === 4 ? u32(o + k * 4) : typ === 5 ? u32(o + k * 8) / (u32(o + k * 8 + 4) || 1) : b[s + o + k]);
        m[u16(e)] = w;
      }
      return m;
    };
    try {
      const a = lies(u32(4)), x = lies(a[0x8769]?.[0]), g = lies(a[0x8825]?.[0]), aus = {};
      const grad = (w, r) => w?.length >= 3 ? (w[0] + w[1] / 60 + w[2] / 3600) * (/[SW]/.test(r) ? -1 : 1) : null;
      const lat = grad(g[2], g[1]), lon = grad(g[4], g[3]);
      if (lat != null && lon != null && (lat || lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { aus.lat = lat; aus.lon = lon; }
      if (g[17]?.length && g[17][0] <= 360) aus.kurs = Math.round(g[17][0]) % 360;
      if (x[0xa405]?.[0]) aus.mm = x[0xa405][0];
      const z = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(x[0x9003] || "");
      if (z) { const t = Date.parse(`${z[1]}-${z[2]}-${z[3]}T${z[4]}${/^[+-]\d\d:\d\d$/.test(x[0x9011] || "") ? x[0x9011] : ""}`); if (t) aus.t = t; }
      return aus;
    } catch { return {}; }
  }
  const alsJpeg = (q, b, h, max, guete) => new Promise((ok, nein) => {
    const f = Math.min(1, max / Math.max(b, h)), c = document.createElement("canvas");
    c.width = Math.round(b * f); c.height = Math.round(h * f); c.getContext("2d").drawImage(q, 0, 0, c.width, c.height);
    c.toBlob(x => { c.width = c.height = 0; x ? ok(x) : nein(new Error("Bild ließ sich nicht sichern")); }, "image/jpeg", guete);
  });
  const fassungen = async (q, b, h) => ({ gross: await alsJpeg(q, b, h, 2400, .86), klein: await alsJpeg(q, b, h, 480, .8) });
  async function datei(f) {
    const info = exif(await f.arrayBuffer()), u = URL.createObjectURL(f), i = new Image();
    try { i.src = u; await i.decode(); return { ...info, t: info.t || f.lastModified || Date.now(), ...await fassungen(i, i.naturalWidth, i.naturalHeight) }; }
    finally { URL.revokeObjectURL(u); }
  }
  return { exif, datei, fassungen };
})();
if (typeof module !== "undefined") module.exports = Foto;
