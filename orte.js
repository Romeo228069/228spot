// Empfehlungen: welche Orte aus OpenStreetMap für einen Dreh taugen und wie sie eingeordnet werden.
// Wird von der App und vom Werkzeug genutzt, das den Datensatz Rhein-Main baut.
(function (z) {
  const KAT = {
    aussicht: { wort: "Aussicht", mehr: "Aussichten", farbe: "#e0782f", suche: "aussicht skyline panorama blick turm hoch" },
    bruecke: { wort: "Brücke", mehr: "Brücken", farbe: "#3d82d6", suche: "brücke bruecke steg main fluss" },
    wasser: { wort: "Wasser", mehr: "Am Wasser", farbe: "#1f93b3", suche: "wasser see teich hafen ufer steg spiegelung" },
    architektur: { wort: "Architektur", mehr: "Architektur", farbe: "#6a62d2", suche: "architektur hochhaus gebäude modern skyline" },
    industrie: { wort: "Industrie", mehr: "Industrie", farbe: "#7a6a5c", suche: "industrie hafen kran wasserturm fabrik schornstein urban" },
    ruine: { wort: "Burg und Ruine", mehr: "Burgen und Ruinen", farbe: "#a0623f", suche: "burg ruine schloss alt historisch lost" },
    kunst: { wort: "Street Art", mehr: "Street Art", farbe: "#cc4a86", suche: "graffiti street art mural wand kunst bunt" },
    parkdeck: { wort: "Parkhaus", mehr: "Parkhäuser", farbe: "#4f6474", suche: "parkhaus parkdeck dach auto urban regen" },
    tunnel: { wort: "Unterführung", mehr: "Unterführungen", farbe: "#57506e", suche: "tunnel unterführung dunkel regen urban" },
    treppe: { wort: "Treppe", mehr: "Treppen", farbe: "#a6771c", suche: "treppe stufen" },
    natur: { wort: "Natur", mehr: "Natur", farbe: "#3b9150", suche: "natur park wald garten felsen grün" }
  };
  const FREI = '["access"!~"^(private|no)$"]';
  // f ist der Umkreis oder Rahmen, zum Beispiel (around:8000,50.1,8.6)
  const abfrage = f => `[out:json][timeout:90];(
nwr["tourism"="viewpoint"]${FREI}${f};
nwr["man_made"="tower"]["tower:type"="observation"]${FREI}${f};
way["man_made"="bridge"]["name"]${f};
way["bridge"]["name"]["highway"~"^(footway|cycleway|pedestrian)$"]${f};
nwr["natural"="water"]["name"]["water"!~"^(basin|wastewater|river|stream)$"]${FREI}${f};
nwr["waterway"="waterfall"]["name"]${f};
nwr["leisure"="marina"]["name"]${f};
nwr["building"]["name"]["height"~"^[1-9][0-9]{2}"]${f};
nwr["building"]["name"]["architect"]["wikidata"]${f};
nwr["man_made"~"^(water_tower|gasometer|crane|chimney)$"]["name"]${f};
nwr["historic"~"^(ruins|castle|city_gate|fort)$"]["name"]${FREI}${f};
nwr["tourism"="artwork"]["artwork_type"~"mural|graffiti"]${f};
nwr["amenity"="parking"]["parking"~"^(multi-storey|rooftop)$"]["name"]${FREI}${f};
way["tunnel"="yes"]["highway"~"^(footway|cycleway|pedestrian|path)$"]${FREI}${f}(if:length()>35);
way["highway"="steps"]["name"]${FREI}${f};
nwr["leisure"~"^(park|garden|nature_reserve)$"]["name"]["wikidata"]${FREI}${f};
nwr["natural"~"^(cliff|rock|stone)$"]["name"]${f};
);out center tags;`;
  function art(t) {
    if (t.tourism === "viewpoint" || t["tower:type"] === "observation") return "aussicht";
    if (t.tourism === "artwork") return "kunst";
    if (/^(ruins|castle|city_gate|fort)$/.test(t.historic || "")) return "ruine";
    if (/^(water_tower|gasometer|crane|chimney)$/.test(t.man_made || "")) return "industrie";
    if (t.amenity === "parking") return "parkdeck";
    if (t.man_made === "bridge" || t.bridge) return "bruecke";
    if (t.tunnel) return "tunnel";
    if (t.highway === "steps") return "treppe";
    if (t.natural === "water" || t.waterway || t.leisure === "marina") return "wasser";
    if (t.building) return "architektur";
    if (t.leisure || t.natural) return "natur";
  }
  const weit = (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(a * Math.PI / 180));
  function ordne(elemente) {
    const l = [];
    for (const e of elemente) {
      const t = e.tags || {}, a = art(t), lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      if (!a || lat == null) continue;
      const name = t["bridge:name"] || t.name || "";
      const blick = /^\d+(\.\d+)?$/.test(t.direction || "") ? Math.round(+t.direction) : undefined;
      // Güte: Name, Wikidata und Wikipedia zeigen, dass der Ort etwas Besonderes ist.
      const g = (name ? 1 : 0) + (t.wikidata ? 1.2 : 0) + (t.wikipedia ? 1 : 0);
      l.push({ id: e.type[0] + e.id, a, n: name, lat: +lat.toFixed(5), lon: +lon.toFixed(5), g, ...(blick !== undefined && { k: blick }) });
    }
    // Derselbe Ort liegt in OSM oft mehrfach: gleiche Art und gleicher Name in 300 m zählt einmal.
    l.sort((x, y) => y.g - x.g);
    const aus = [];
    for (const o of l) if (!aus.some(p => p.a === o.a && (p.n === o.n ? weit(p.lat, p.lon, o.lat, o.lon) < 300 : weit(p.lat, p.lon, o.lat, o.lon) < 25))) aus.push(o);
    return aus;
  }
  const DIENSTE = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
  // Zeigt ein Foto wirklich diesen Ort? Nur wenn sein Titel ein eigenes Wort des Ortsnamens nennt.
  const glatt = t => t.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const ALLERWELT = /^(frankfurt|main|alte[rs]?|neue[rs]?|street|haus|platz|park|bruecke|turm|steg|strasse|parkhaus|garten|treppe|museum)$/;
  function passt(name, titel) {
    const n = glatt(name || ""), t = glatt(titel).replace(/_/g, " "); if (!n) return false; if (t.includes(n)) return true;
    return n.split(/[^a-z0-9]+/).some(w => w.length > 4 && !ALLERWELT.test(w) && t.includes(w));
  }
  z.ORTE = { KAT, abfrage, ordne, weit, DIENSTE, passt };
})(typeof self !== "undefined" ? self : globalThis);
