// Aktionen der Auslieferung (F-FA): verladen, zugestellt, zurück auf "neu", Tourreihenfolge, Navigation.
// Alles wird lokal gespeichert und später abgeglichen – funktioniert also auch ohne Netz.
// Der Server prüft dieselben Regeln noch einmal (backend/pb_hooks/main.pb.js).
import regeln from "@regeln";
import { db, type Status, type Verkauf } from "./db";
import { aendern } from "./sync";
import type { Rolle } from "./verbindung";

/** Darf die Rolle diesen Statuswechsel auslösen? (gleiche Regel wie auf dem Server) */
export function darf(rolle: Rolle, von: Status, nach: Status): boolean {
  return regeln.pruefeStatuswechsel(von, nach, rolle) === null;
}

/** Tourreihenfolge für neu verladene Bäume: fortlaufend nach der höchsten eigenen. */
export function tourPositionen(anzahl: number, hoechsteEigene: number): number[] {
  return Array.from({ length: anzahl }, (_, i) => hoechsteEigene + 1 + i);
}

async function hoechsteTourPos(fahrerId: string): Promise<number> {
  const eigene = await db.verkaeufe.where("status").equals("verladen").filter((v) => (v.fahrer || []).includes(fahrerId)).toArray();
  return Math.max(0, ...eigene.map((v) => v.tour_pos || 0));
}

/** Bäume auf das eigene Fahrzeug laden (in der gewählten Reihenfolge). */
export async function verladen(ids: string[], fahrerId: string): Promise<void> {
  const pos = tourPositionen(ids.length, await hoechsteTourPos(fahrerId));
  const jetzt = new Date().toISOString();
  for (let i = 0; i < ids.length; i++) {
    await aendern("verkaeufe", ids[i], { status: "verladen", fahrer: [fahrerId], zeit_verladen: jetzt, tour_pos: pos[i] });
  }
}

/** Bäume als zugestellt melden. */
export async function zustellen(ids: string[]): Promise<void> {
  const jetzt = new Date().toISOString();
  for (const id of ids) await aendern("verkaeufe", id, { status: "geliefert", zeit_geliefert: jetzt, tour_pos: 0 });
}

/** Verladene Bäume zurück auf "neu" (Fahrer und Zeitpunkte leeren). */
export async function zuruecksetzen(ids: string[]): Promise<void> {
  for (const id of ids) {
    await aendern("verkaeufe", id, { status: "neu", fahrer: [], zeit_verladen: "", zeit_geliefert: "", tour_pos: 0 });
  }
}

/**
 * Baum in der Tour nach oben/unten schieben: tauscht die Tourreihenfolge mit dem Nachbarn.
 * `liste` ist so sortiert, wie sie angezeigt wird (höchste Position oben).
 */
export function tauschPartner(liste: Verkauf[], id: string, richtung: "hoch" | "runter"): Verkauf | null {
  const i = liste.findIndex((v) => v.id === id);
  const j = richtung === "hoch" ? i - 1 : i + 1;
  return i >= 0 && j >= 0 && j < liste.length ? liste[j] : null;
}

export async function verschieben(liste: Verkauf[], id: string, richtung: "hoch" | "runter"): Promise<void> {
  const a = liste.find((v) => v.id === id);
  const b = tauschPartner(liste, id, richtung);
  if (!a || !b) return;
  let pa = a.tour_pos || 0;
  let pb = b.tour_pos || 0;
  if (pa === pb) pb = richtung === "hoch" ? pa + 1 : Math.max(0, pa - 1);
  await aendern("verkaeufe", a.id, { tour_pos: pb });
  await aendern("verkaeufe", b.id, { tour_pos: pa });
}

export type NaviApp = "google" | "apple";

/** Standard-Navi je Gerät: iPhone/iPad -> Apple Karten, sonst Google Maps. */
export function standardNavi(userAgent: string): NaviApp {
  return /iPhone|iPad|iPod|Macintosh.*Mobile/.test(userAgent) ? "apple" : "google";
}

/** Link, der die Navigation zum Baum startet (Koordinaten, sonst Adresse). */
export function naviLink(v: Pick<Verkauf, "lat" | "lng" | "adresse">, app: NaviApp): string {
  const ziel = v.lat && v.lng ? `${v.lat},${v.lng}` : v.adresse;
  return app === "apple"
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(ziel)}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ziel)}&travelmode=driving`;
}
