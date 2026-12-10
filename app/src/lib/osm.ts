// Straßenverzeichnis aus OpenStreetMap (Overpass-API) laden.
// Übertragen wird nur der Ortsname – keine Kundendaten.
// Ergebnis: alle benannten Straßen im Gemeindegebiet, mit Mittelpunkt (für die Karte als Ersatzposition).

export interface OsmStrasse {
  name: string;
  lat: number;
  lng: number;
}

const STRASSENARTEN = [
  "residential", "living_street", "unclassified", "tertiary", "secondary", "primary",
  "pedestrian", "service", "road", "trunk",
].join("|");

export function overpassAbfrage(ort: string): string {
  const o = ort.replace(/["\\]/g, "");
  return (
    `[out:json][timeout:60];` +
    `area["name"="${o}"]["boundary"="administrative"]->.ort;` +
    `way(area.ort)["highway"~"^(${STRASSENARTEN})$"]["name"];` +
    `out center tags;` +
    // Stichprobe von Hausadressen für die Postleitzahl(en) des Ortes
    `nwr(area.ort)["addr:postcode"];` +
    `out tags 500;`
  );
}

interface OverpassElement {
  type: string;
  tags?: { name?: string; highway?: string; "addr:postcode"?: string };
  center?: { lat: number; lon: number };
}

/** Antwort auswerten: gleichnamige Abschnitte zu einer Straße zusammenfassen (Mittelwert). */
export function strassenAusOverpass(antwort: { elements?: OverpassElement[] }): OsmStrasse[] {
  const summen = new Map<string, { lat: number; lng: number; n: number }>();
  for (const el of antwort.elements ?? []) {
    if (el.type !== "way" || !el.tags?.highway) continue;
    const name = el.tags?.name?.trim();
    if (!name || !el.center) continue;
    const s = summen.get(name) ?? { lat: 0, lng: 0, n: 0 };
    s.lat += el.center.lat;
    s.lng += el.center.lon;
    s.n++;
    summen.set(name, s);
  }
  return [...summen.entries()]
    .map(([name, s]) => ({ name, lat: +(s.lat / s.n).toFixed(6), lng: +(s.lng / s.n).toFixed(6) }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/** Öffentliche Overpass-Server; ist einer überlastet, wird der nächste versucht. */
export const OVERPASS_SERVER = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

/** Overpass meldet Überlastung/Zeitüberschreitung teils mit Status 200 und einem "remark". */
export function istUeberlastet(antwort: { remark?: string; error?: string; elements?: unknown }): boolean {
  if (antwort.error || !Array.isArray(antwort.elements)) return true; // Fehler- oder Sperrmeldung statt Daten
  return /runtime error|timeout|too busy|out of memory/i.test(antwort.remark ?? "");
}

/**
 * Postleitzahl(en) des Ortes aus den Hausadressen: häufigste zuerst,
 * seltene Ausreißer (unter 10 %, z. B. Grenzhäuser) werden weggelassen.
 */
export function plzAusOverpass(antwort: { elements?: OverpassElement[] }): string[] {
  const zaehler = new Map<string, number>();
  let gesamt = 0;
  for (const el of antwort.elements ?? []) {
    const p = el.tags?.["addr:postcode"]?.trim();
    if (!p || !/^\d{5}$/.test(p)) continue;
    zaehler.set(p, (zaehler.get(p) ?? 0) + 1);
    gesamt++;
  }
  return [...zaehler.entries()]
    .filter(([, n]) => n / gesamt >= 0.1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([p]) => p);
}

export interface OrtDaten {
  strassen: OsmStrasse[];
  plz: string[]; // eine PLZ = eindeutig; mehrere = Nutzer wählt/tippt selbst
}

export async function strassenLaden(ort: string, server = OVERPASS_SERVER): Promise<OrtDaten> {
  const body = "data=" + encodeURIComponent(overpassAbfrage(ort));
  for (const url of server) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
      if (!r.ok) continue;
      const antwort = await r.json();
      if (istUeberlastet(antwort)) continue;
      return { strassen: strassenAusOverpass(antwort), plz: plzAusOverpass(antwort) };
    } catch {
      /* nächsten Server versuchen */
    }
  }
  throw new Error("OpenStreetMap ist gerade überlastet. Bitte in ein paar Minuten noch einmal versuchen.");
}
