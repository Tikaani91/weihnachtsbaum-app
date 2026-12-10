// Logik des Erfassungsformulars (F-VK im Lastenheft) – ohne Oberfläche, damit testbar.
import regeln from "@regeln";
import type { Basis, Saison, Verkauf } from "./db";

export const NOTIZ_VORSCHLAEGE = ["Haustür", "Carport", "Garage", "Garten"];

export interface Entwurf {
  id: string;
  lieferung: boolean | null; // null = noch nicht gewählt
  baum_nr: number;
  name: string;
  strasse: string; // Auswahl aus dem Straßenverzeichnis (nur Hilfsfeld)
  hausnummer: string; // nur Hilfsfeld
  ort: string; // Ort der Lieferung (Vorauswahl: Ort der Saison) – Hilfsfeld
  plz: string; // PLZ der Lieferung – Hilfsfeld
  adresse: string;
  notiz: string;
  email: string;
  preis: number;
  bezahlart: "" | "bar" | "karte";
  geld_erhalten: number;
  bezahlt: boolean;
  stammkunde: string;
  online_bestellung: string;
  alsStammkunde: boolean;
}

export function leererEntwurf(id: string): Entwurf {
  return {
    id,
    lieferung: null,
    baum_nr: 0,
    name: "",
    strasse: "",
    hausnummer: "",
    ort: "",
    plz: "",
    adresse: "",
    notiz: "",
    email: "",
    preis: 0,
    bezahlart: "",
    geld_erhalten: 0,
    bezahlt: false,
    stammkunde: "",
    online_bestellung: "",
    alsStammkunde: false,
  };
}

/** Bestehenden Verkauf zum Bearbeiten laden. */
export function entwurfAus(v: Verkauf): Entwurf {
  return {
    ...leererEntwurf(v.id),
    lieferung: v.lieferung,
    baum_nr: v.baum_nr || 0,
    name: v.name || "",
    adresse: v.adresse || "",
    notiz: v.notiz || "",
    email: v.email || "",
    preis: v.preis || 0,
    bezahlart: v.bezahlart || "",
    geld_erhalten: v.geld_erhalten || 0,
    bezahlt: !!v.bezahlt,
    stammkunde: v.stammkunde || "",
    online_bestellung: v.online_bestellung || "",
  };
}

/** "Straße Hausnummer, PLZ Ort" – wie in der AppSheet-App. */
export function adresseBilden(strasse: string, hausnummer: string, plz: string, ort: string): string {
  const s = [strasse.trim(), hausnummer.trim()].filter(Boolean).join(" ");
  const o = [plz.trim(), ort.trim()].filter(Boolean).join(" ");
  return [s, o].filter(Boolean).join(", ");
}

const klein = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** Ortsname vereinheitlichen: Leerzeichen säubern, "neuenrade" -> "Neuenrade". */
export function ortNormalisieren(ort: string): string {
  const o = ort.trim().replace(/\s+/g, " ");
  return o && o === o.toLowerCase() ? o.charAt(0).toUpperCase() + o.slice(1) : o;
}

/** Straßen eines Ortes. Einträge ohne Ort zählen zum Standardort (älteres Verzeichnis/Import). */
export function strassenImOrt(strassen: Basis[], ort: string, standardOrt: string): Basis[] {
  const o = klein(ort);
  if (!o) return [];
  return strassen.filter((s) => klein(s.ort) === o || (!s.ort && o === klein(standardOrt)));
}

/** Alle Orte, für die es Straßen gibt (für die Vorschlagsliste im Ort-Feld). */
export function bekannteOrte(strassen: Basis[], standardOrt: string): string[] {
  const orte = new Map<string, string>();
  if (standardOrt) orte.set(klein(standardOrt), standardOrt);
  for (const s of strassen) if (s.ort && !orte.has(klein(s.ort))) orte.set(klein(s.ort), String(s.ort));
  return [...orte.values()].sort((a, b) => a.localeCompare(b, "de"));
}

/** Postleitzahlen, die für einen Ort im Verzeichnis stehen. */
export function plzImOrt(strassen: Basis[], ort: string): string[] {
  const o = klein(ort);
  return [...new Set(strassen.filter((s) => klein(s.ort) === o && s.plz).map((s) => String(s.plz)))].sort();
}

/**
 * Vorläufige Kartenposition gleich beim Speichern, damit der Baum sofort auf der Karte steht:
 * bekannte Position des Stammkunden (gleiche Adresse) oder Mitte der gewählten Straße.
 * Der Server ersetzt sie danach durch die genaue Position der Hausnummer.
 */
export function vorlaeufigePosition(
  e: Pick<Entwurf, "lieferung" | "adresse" | "stammkunde" | "strasse" | "ort">,
  strassen: Basis[],
  stammkunden: Basis[],
  standardOrt: string
): { lat: number; lng: number } | null {
  if (!e.lieferung || !e.adresse.trim()) return null;
  const hatPos = (x?: Basis) => !!x && Number(x.lat) !== 0 && Number(x.lng) !== 0 && !!x.lat && !!x.lng;
  if (e.stammkunde) {
    const k = stammkunden.find((x) => x.id === e.stammkunde);
    if (hatPos(k) && klein(k!.adresse) === klein(e.adresse)) return { lat: Number(k!.lat), lng: Number(k!.lng) };
  }
  if (e.strasse && klein(e.adresse).startsWith(klein(e.strasse))) {
    const s = strassenImOrt(strassen, e.ort, standardOrt).find((x) => klein(x.name) === klein(e.strasse));
    if (hatPos(s)) return { lat: Number(s!.lat), lng: Number(s!.lng) };
  }
  return null;
}

/** Anzeige eines Stammkunden in der Vorschlagsliste: "Name – Straße Nr". */
export function stammkundeAnzeige(k: Basis): string {
  const adr = String(k.adresse || "").split(",")[0].trim();
  return adr ? `${k.name} – ${adr}` : String(k.name);
}

/** Vorschläge für eine Sucheingabe (Groß/Klein egal, Treffer am Wortanfang zuerst). */
export function suche<T>(liste: T[], eingabe: string, text: (x: T) => string, max = 8): T[] {
  const q = eingabe.trim().toLowerCase();
  if (q.length < 2) return [];
  const treffer = liste.filter((x) => text(x).toLowerCase().includes(q));
  const anfang = (x: T) => (text(x).toLowerCase().startsWith(q) ? 0 : 1);
  return treffer.sort((a, b) => anfang(a) - anfang(b) || text(a).localeCompare(text(b))).slice(0, max);
}

/**
 * Nächste Baumnummer: kleinste reservierte, die noch nicht vergeben ist.
 * Ohne Vorrat (offline): höchste bekannte + 1, als "vorläufig" gekennzeichnet.
 */
export function baumnummerVorschlag(
  vorrat: number[],
  belegt: Set<number>,
  max: number
): { nummer: number; vorlaeufig: boolean } {
  const frei = vorrat.filter((n) => !belegt.has(n)).sort((a, b) => a - b);
  if (frei.length) return { nummer: frei[0], vorlaeufig: false };
  const hoechste = Math.max(0, ...vorrat, ...belegt);
  return { nummer: hoechste < max ? hoechste + 1 : 0, vorlaeufig: true };
}

/** Darf das Formular gespeichert werden? Liefert Fehlermeldungen. */
export function pruefeEntwurf(e: Entwurf, saison: Saison | undefined, belegt: Set<number>): string[] {
  const f: string[] = [];
  if (e.lieferung === null) f.push("Bitte wählen: Lieferung ja oder nein.");
  if (!saison) {
    f.push("Noch keine Saison geladen – bitte einmal mit Netz abgleichen.");
    return f;
  }
  f.push(
    ...regeln.pruefeVerkauf(
      {
        lieferung: !!e.lieferung,
        baum_nr: e.baum_nr,
        name: e.name,
        adresse: e.adresse,
        preis: e.preis,
        bezahlart: e.bezahlart,
      },
      saison
    )
  );
  if (e.lieferung && e.baum_nr && belegt.has(e.baum_nr)) f.push(`Baumnummer ${e.baum_nr} ist schon vergeben.`);
  if (!e.preis) f.push("Bitte einen Preis eingeben.");
  if (!e.bezahlart) f.push("Bitte Bezahlart wählen (Bar oder Karte).");
  if (e.bezahlart === "bar") {
    if (e.geld_erhalten < e.preis) f.push("Erhaltenes Geld ist weniger als der Preis.");
    if (!e.bezahlt) f.push("Bitte „bezahlt“ bestätigen.");
  }
  if (e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email)) f.push("E-Mail-Adresse ist ungültig.");
  return f;
}

/** Datensatz, der an den Server geht (ohne Hilfsfelder). */
export function alsVerkauf(e: Entwurf, saisonId: string, geraet: string): Record<string, unknown> {
  const lieferung = !!e.lieferung;
  return {
    saison: saisonId,
    lieferung,
    baum_nr: lieferung ? e.baum_nr : 0,
    name: e.name.trim(),
    adresse: lieferung ? e.adresse.trim() : "",
    notiz: lieferung ? e.notiz.trim() : "",
    email: e.email.trim(),
    preis: e.preis,
    bezahlart: e.bezahlart || "bar",
    geld_erhalten: e.bezahlart === "bar" ? e.geld_erhalten : 0,
    bezahlt: e.bezahlt,
    stammkunde: lieferung ? e.stammkunde : "",
    online_bestellung: lieferung ? e.online_bestellung : "",
    geraet,
  };
}

/** Nur geänderte Felder (für Bearbeiten). */
export function unterschiede(alt: Record<string, unknown>, neu: Record<string, unknown>): Record<string, unknown> {
  const d: Record<string, unknown> = {};
  for (const k of Object.keys(neu)) if (k !== "geraet" && k !== "saison" && neu[k] !== (alt[k] ?? "")) d[k] = neu[k];
  return d;
}

export const wechselgeld = (geld: number, preis: number) => regeln.wechselgeld(geld, preis);
export const geldVorschlag = (preis: number) => regeln.vorschlagGeldErhalten(preis);

/**
 * Link, der die SumUp-App mit Betrag öffnet (SumUp "URL Scheme" API).
 * Nach der Zahlung ruft SumUp `callback` auf und hängt ?smp-status=…&foreign-tx-id=… an.
 */
export function sumupLink(p: {
  betrag: number;
  titel: string;
  email: string;
  affiliateKey: string;
  vorgang: string;
  callback: string;
}): string {
  const q = new URLSearchParams({
    "affiliate-key": p.affiliateKey,
    total: p.betrag.toFixed(2),
    currency: "EUR",
    title: p.titel,
    "foreign-tx-id": p.vorgang,
    callback: p.callback,
  });
  if (p.email) q.set("receipt-email", p.email);
  return "sumupmerchant://pay/1.0?" + q.toString();
}

/** Rückmeldung von SumUp aus der Adresse lesen. */
export function sumupRueckmeldung(search: string): { erfolg: boolean; vorgang: string; meldung: string } | null {
  const p = new URLSearchParams(search);
  const status = p.get("smp-status");
  if (!status) return null;
  return {
    erfolg: status === "success",
    vorgang: p.get("foreign-tx-id") || "",
    meldung: p.get("smp-message") || "",
  };
}
