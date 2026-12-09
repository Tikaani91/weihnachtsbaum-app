// Auswertungen für die Admin-Ansichten (F-AD) – reine Funktionen, damit testbar.
import type { Basis, Fahrer, Status, Verkauf } from "./db";

export interface Balken {
  schluessel: string;
  name: string;
  anzahl: number;
}

/** Anzahl Bäume je Fahrer (z. B. Status "verladen" = Beladung, "geliefert" = Fahrerwertung). */
export function jeFahrer(verkaeufe: Verkauf[], fahrer: Fahrer[], status: Status): Balken[] {
  const namen = new Map(fahrer.map((f) => [f.id, f.name]));
  const zaehler = new Map<string, number>();
  for (const v of verkaeufe) {
    if (!v.lieferung || v.status !== status) continue;
    for (const f of v.fahrer || []) zaehler.set(f, (zaehler.get(f) || 0) + 1);
  }
  return [...zaehler.entries()]
    .map(([id, anzahl]) => ({ schluessel: id, name: namen.get(id) || "Unbekannt", anzahl }))
    .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name));
}

/** Lieferungen nach Status. */
export function statusVerteilung(verkaeufe: Verkauf[]): Balken[] {
  const l = verkaeufe.filter((v) => v.lieferung);
  return (["neu", "verladen", "geliefert"] as Status[]).map((s) => ({
    schluessel: s,
    name: s,
    anzahl: l.filter((v) => v.status === s).length,
  }));
}

export interface Kennzahlen {
  verkauft: number;
  lieferung: number;
  mitnahme: number;
  umsatz: number;
  bar: number;
  karte: number;
  offenBezahlt: number; // Barverkäufe ohne "bezahlt"
}

export function kennzahlen(verkaeufe: Verkauf[]): Kennzahlen {
  const summe = (l: Verkauf[]) => Math.round(l.reduce((s, v) => s + (v.preis || 0), 0) * 100) / 100;
  return {
    verkauft: verkaeufe.length,
    lieferung: verkaeufe.filter((v) => v.lieferung).length,
    mitnahme: verkaeufe.filter((v) => !v.lieferung).length,
    umsatz: summe(verkaeufe),
    bar: summe(verkaeufe.filter((v) => v.bezahlart !== "karte")),
    karte: summe(verkaeufe.filter((v) => v.bezahlart === "karte")),
    offenBezahlt: verkaeufe.filter((v) => !v.bezahlt).length,
  };
}

export type Filter = "alle" | Status | "mitnahme";

/** Suche (Name, Adresse, Baumnummer, Notiz) und Filter für die Übersicht; neueste zuerst. */
export function filtern(verkaeufe: Verkauf[], suche: string, filter: Filter): Verkauf[] {
  const q = suche.trim().toLowerCase();
  return verkaeufe
    .filter((v) => {
      if (filter === "mitnahme") return !v.lieferung;
      if (filter !== "alle") return v.lieferung && v.status === filter;
      return true;
    })
    .filter((v) => {
      if (!q) return true;
      if (/^\d+$/.test(q)) return v.baum_nr === Number(q) || v.lfd_nr === Number(q);
      return [v.name, v.adresse, v.notiz, v.email].some((t) => (t || "").toLowerCase().includes(q));
    })
    .sort((a, b) => (b.lfd_nr || 0) - (a.lfd_nr || 0) || (b.zeit_neu || "").localeCompare(a.zeit_neu || ""));
}

// ---------------------------------------------------------------------------
// CSV-Export (Excel-freundlich: Semikolon, Dezimalkomma, UTF-8 mit BOM)
// ---------------------------------------------------------------------------

function zelle(w: unknown): string {
  const s = w === null || w === undefined ? "" : String(w);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const zahl = (n: number) => (n ? String(n).replace(".", ",") : "0");
const zeit = (iso: string) => (iso ? new Date(iso).toLocaleString("de-DE") : "");

export function csv(kopf: string[], zeilen: unknown[][]): string {
  return "﻿" + [kopf, ...zeilen].map((z) => z.map(zelle).join(";")).join("\r\n") + "\r\n";
}

export function verkaeufeCsv(verkaeufe: Verkauf[], fahrer: Fahrer[]): string {
  const namen = new Map(fahrer.map((f) => [f.id, f.name]));
  const kopf = [
    "Lfd. Nr.", "Baumnummer", "Lieferung", "Name", "Adresse", "Notiz", "E-Mail", "Preis", "Bezahlart",
    "Geld erhalten", "Bezahlt", "Status", "Fahrer", "Zeitpunkt neu", "Zeitpunkt verladen", "Zeitpunkt geliefert", "Gerät",
  ];
  const zeilen = [...verkaeufe]
    .sort((a, b) => (a.lfd_nr || 0) - (b.lfd_nr || 0))
    .map((v) => [
      v.lfd_nr, v.baum_nr || "", v.lieferung ? "ja" : "nein", v.name, v.adresse, v.notiz, v.email, zahl(v.preis),
      v.bezahlart, zahl(v.geld_erhalten), v.bezahlt ? "ja" : "nein", v.status,
      (v.fahrer || []).map((f) => namen.get(f) || f).join(", "),
      zeit(v.zeit_neu), zeit(v.zeit_verladen), zeit(v.zeit_geliefert), v.geraet,
    ]);
  return csv(kopf, zeilen);
}

export function stammkundenCsv(kunden: Basis[]): string {
  return csv(
    ["Name", "Adresse", "E-Mail", "Notiz"],
    [...kunden].sort((a, b) => String(a.name).localeCompare(String(b.name))).map((k) => [k.name, k.adresse, k.email, k.notiz])
  );
}

/** Datei im Browser herunterladen. */
export function herunterladen(dateiname: string, inhalt: string): void {
  const url = URL.createObjectURL(new Blob([inhalt], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
