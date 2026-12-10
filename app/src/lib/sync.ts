// Abgleich zwischen lokaler Datenbank und Server.
//
// Schreiben:  Änderung lokal speichern + Eintrag in die Outbox  ->  sofort sichtbar, auch offline.
// Senden:     Outbox der Reihe nach an den Server; Antwort ersetzt den lokalen Stand.
// Holen:      alles mit "updated >= letzter Stand" je Collection; dazu Live-Updates (Realtime).
// Löschungen: beim vollen Abgleich werden lokale Datensätze entfernt, die es auf dem Server nicht mehr gibt.
import { writable } from "svelte/store";
import { db, tabelle, SYNC_COLLECTIONS, type Basis, type OutboxEintrag, type SyncCollection } from "./db";
import { fehlertext, istNetzfehler, neueId } from "./pb";

/** Was der Abgleich vom Server braucht – austauschbar für Tests. */
export interface Server {
  angemeldet(): boolean;
  anlegen(c: SyncCollection, daten: Record<string, unknown>): Promise<Basis>;
  aendern(c: SyncCollection, id: string, daten: Record<string, unknown>): Promise<Basis>;
  loeschen(c: SyncCollection, id: string): Promise<void>;
  eins(c: SyncCollection, id: string): Promise<Basis | null>;
  seit(c: SyncCollection, stand: string): Promise<Basis[]>;
  alleIds(c: SyncCollection): Promise<string[]>;
  /** Anmeldung beim Server wirklich gültig? (false = neu anmelden; wirft bei Netzfehler) */
  anmeldungPruefen(): Promise<boolean>;
}

export interface SyncZustand {
  online: boolean;
  laeuft: boolean;
  offen: number;
  fehler: number;
  letzter: string;
  meldung: string;
  anmeldungNoetig: boolean; // Anmeldung abgelaufen: nichts senden, nichts verwerfen
}

export const syncZustand = writable<SyncZustand>({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  laeuft: false,
  offen: 0,
  fehler: 0,
  letzter: "",
  meldung: "",
  anmeldungNoetig: false,
});

let server: Server | null = null;
let laeuft = false;
let nochmal = false;
let vollerAbgleichFaellig = true;

/** Abbruch des Abgleichs, weil die Anmeldung erneuert werden muss (Daten bleiben erhalten). */
class AnmeldungNoetig extends Error {}

export function serverSetzen(s: Server | null): void {
  server = s;
  vollerAbgleichFaellig = true;
}

/** Nur die Felder, die an den Server gehen (ohne lokale Hilfsfelder und Systemfelder). */
function serverFelder(r: Record<string, unknown>): Record<string, unknown> {
  const d: Record<string, unknown> = {};
  for (const [k, w] of Object.entries(r)) {
    if (k.startsWith("_") || ["id", "created", "updated", "collectionId", "collectionName", "expand"].includes(k)) continue;
    if (w !== undefined) d[k] = w;
  }
  return d;
}

/** Felder, die nur der Server verwaltet bzw. die PocketBase zusätzlich mitschickt. */
function bereinigen(r: Record<string, unknown>): Basis {
  const { collectionId, collectionName, expand, ...rest } = r;
  void collectionId;
  void collectionName;
  void expand;
  return rest as Basis;
}

// ---------------------------------------------------------------------------
// Schreiben (von der Oberfläche aus)
// ---------------------------------------------------------------------------

/** Neuen Datensatz anlegen. Gibt die (auf dem Gerät erzeugte) ID zurück. */
export async function anlegen(c: SyncCollection, daten: Record<string, unknown>, vorgabeId?: string): Promise<string> {
  const id = vorgabeId || neueId();
  const jetzt = new Date().toISOString();
  await db.transaction("rw", tabelle(c), db.outbox, async () => {
    await tabelle(c).put({ ...daten, id, created: jetzt, updated: jetzt, _lokal: true });
    await db.outbox.add({ collection: c, recordId: id, op: "create", daten, erstellt: jetzt });
  });
  anstossen();
  return id;
}

/** Felder eines Datensatzes ändern. */
export async function aendern(c: SyncCollection, id: string, daten: Record<string, unknown>): Promise<void> {
  await db.transaction("rw", tabelle(c), db.outbox, async () => {
    const alt = await tabelle(c).get(id);
    if (alt?._fehler) {
      // Vom Server abgelehnte Neuanlage (z. B. doppelte Baumnummer): korrigiert erneut als Neuanlage senden
      const voll = serverFelder({ ...alt, ...daten });
      await tabelle(c).put({ ...alt, ...daten, _lokal: true, _fehler: undefined });
      await db.outbox.where("recordId").equals(id).delete();
      await db.outbox.add({ collection: c, recordId: id, op: "create", daten: voll, erstellt: new Date().toISOString() });
      return;
    }
    await tabelle(c).update(id, { ...daten, _lokal: true });
    await db.outbox.add({ collection: c, recordId: id, op: "update", daten, erstellt: new Date().toISOString() });
  });
  anstossen();
}

/** Datensatz löschen (Rechte prüft der Server). */
export async function loeschen(c: SyncCollection, id: string): Promise<void> {
  await db.transaction("rw", tabelle(c), db.outbox, async () => {
    await tabelle(c).delete(id);
    await db.outbox.add({ collection: c, recordId: id, op: "delete", daten: {}, erstellt: new Date().toISOString() });
  });
  anstossen();
}

// ---------------------------------------------------------------------------
// Server-Stand übernehmen
// ---------------------------------------------------------------------------

/** Server-Datensatz lokal speichern; noch nicht gesendete eigene Änderungen bleiben obenauf. */
export async function uebernehmen(c: SyncCollection, roh: Record<string, unknown>): Promise<void> {
  const rec = bereinigen(roh);
  const offen = await db.outbox.where("recordId").equals(rec.id).filter((e) => !e.fehler).sortBy("nr");
  if (offen.some((e) => e.op === "delete")) return;
  let stand: Basis = rec;
  for (const e of offen) stand = { ...stand, ...e.daten };
  if (offen.length) stand._lokal = true;
  else delete stand._lokal;
  delete stand._fehler;
  await tabelle(c).put(stand);
}

async function entfernen(c: SyncCollection, id: string): Promise<void> {
  const offen = await db.outbox.where("recordId").equals(id).filter((e) => !e.fehler).count();
  const lokal = await tabelle(c).get(id);
  // Abgelehnte Neuanlagen gibt es auf dem Server (noch) nicht – sie bleiben, bis sie korrigiert sind
  if (!offen && !lokal?._fehler) await tabelle(c).delete(id);
}

/** Bei abgelehnten Änderungen: den echten Server-Stand wiederherstellen. */
async function serverStandWiederherstellen(c: SyncCollection, id: string): Promise<void> {
  if (!server) return;
  const rec = await server.eins(c, id);
  if (rec) await uebernehmen(c, rec);
  else await entfernen(c, id);
}

// ---------------------------------------------------------------------------
// Senden
// ---------------------------------------------------------------------------

async function senden(): Promise<void> {
  if (!server) return;
  for (;;) {
    const e = await db.outbox.orderBy("nr").filter((x) => !x.fehler).first();
    if (!e) return;
    try {
      let antwort: Basis | null = null;
      if (e.op === "create") {
        try {
          antwort = await server.anlegen(e.collection, { ...e.daten, id: e.recordId });
        } catch (err) {
          // Antwort ging verloren, Datensatz existiert schon -> als Änderung senden
          if (istNetzfehler(err) || !(await server.eins(e.collection, e.recordId))) throw err;
          antwort = await server.aendern(e.collection, e.recordId, e.daten);
        }
      } else if (e.op === "update") {
        antwort = await server.aendern(e.collection, e.recordId, e.daten);
      } else {
        await server.loeschen(e.collection, e.recordId);
      }
      await db.outbox.delete(e.nr!);
      if (antwort) await uebernehmen(e.collection, antwort);
    } catch (err) {
      if (istNetzfehler(err)) throw err; // später erneut versuchen
      // Abgelaufene Anmeldung sieht für den Server wie "nicht erlaubt" aus – vorher prüfen, sonst ginge Arbeit verloren
      if (!(await server.anmeldungPruefen())) throw new AnmeldungNoetig();
      await markiereFehler(e, fehlertext(err));
    }
  }
}

async function markiereFehler(e: OutboxEintrag, text: string): Promise<void> {
  if (e.op === "create" && e.collection === "strassen") {
    // Straße gab es schon (z. B. zwei Geräte haben denselben Ort gleichzeitig geladen) – einfach verwerfen,
    // der vorhandene Eintrag kommt beim nächsten Abgleich vom Server.
    await db.outbox.where("recordId").equals(e.recordId).delete();
    await tabelle(e.collection).delete(e.recordId);
    return;
  }
  if (e.op === "create") {
    // Neuanlage abgelehnt: NICHT verwerfen (z. B. verkaufter Baum), sondern zur Korrektur markieren
    await db.outbox.where("recordId").equals(e.recordId).filter((x) => x.nr !== e.nr).delete();
    await db.outbox.update(e.nr!, { fehler: text });
    await tabelle(e.collection).update(e.recordId, { _fehler: text, _lokal: true });
    return;
  }
  await db.outbox.update(e.nr!, { fehler: text });
  // Folgeänderungen am selben Datensatz würden ebenfalls scheitern
  await db.outbox
    .where("recordId")
    .equals(e.recordId)
    .filter((x) => !x.fehler && x.nr! > e.nr!)
    .modify({ fehler: "Folgeänderung von: " + text });
  await serverStandWiederherstellen(e.collection, e.recordId);
}

// ---------------------------------------------------------------------------
// Holen
// ---------------------------------------------------------------------------

async function holen(voll: boolean): Promise<void> {
  if (!server) return;
  for (const c of SYNC_COLLECTIONS) {
    const schluessel = "stand_" + c;
    const stand = (await db.meta.get(schluessel))?.wert ?? "";
    const liste = await server.seit(c, stand);
    for (const r of liste) await uebernehmen(c, r);
    if (liste.length) await db.meta.put({ schluessel, wert: String(liste[liste.length - 1].updated ?? stand) });

    if (voll && stand) {
      const aufServer = new Set(await server.alleIds(c));
      const lokal = (await tabelle(c).toCollection().primaryKeys()) as string[];
      for (const id of lokal) if (!aufServer.has(id)) await entfernen(c, id);
    }
  }
}

// ---------------------------------------------------------------------------
// Steuerung
// ---------------------------------------------------------------------------

async function zaehlen(): Promise<void> {
  const alle = await db.outbox.toArray();
  syncZustand.update((z) => ({
    ...z,
    offen: alle.filter((e) => !e.fehler).length,
    fehler: alle.filter((e) => e.fehler).length,
  }));
}

let laufenderAbgleich: Promise<void> | null = null;

/**
 * Einen Abgleich durchführen. Läuft nie doppelt: Wer während eines laufenden Abgleichs aufruft,
 * bekommt dessen Promise (inklusive einer weiteren Runde für die neuen Änderungen).
 */
export function abgleichen(): Promise<void> {
  if (laeuft && laufenderAbgleich) {
    nochmal = true;
    return laufenderAbgleich;
  }
  laufenderAbgleich = abgleichDurchfuehren().finally(() => (laufenderAbgleich = null));
  return laufenderAbgleich;
}

async function abgleichDurchfuehren(): Promise<void> {
  if (!server) return;
  if (!server.angemeldet()) {
    syncZustand.update((z) => ({ ...z, anmeldungNoetig: true }));
    await zaehlen();
    return;
  }
  laeuft = true;
  syncZustand.update((z) => ({ ...z, laeuft: true }));
  try {
    do {
      nochmal = false;
      await senden();
      const voll = vollerAbgleichFaellig;
      await holen(voll);
      if (voll) vollerAbgleichFaellig = false;
    } while (nochmal);
    syncZustand.update((z) => ({ ...z, online: true, letzter: new Date().toISOString(), meldung: "", anmeldungNoetig: false }));
  } catch (err) {
    if (err instanceof AnmeldungNoetig) {
      syncZustand.update((z) => ({ ...z, anmeldungNoetig: true, meldung: "Anmeldung abgelaufen – bitte neu anmelden." }));
      return;
    }
    syncZustand.update((z) => ({ ...z, online: !istNetzfehler(err) ? z.online : false, meldung: fehlertext(err) }));
  } finally {
    laeuft = false;
    syncZustand.update((z) => ({ ...z, laeuft: false }));
    await zaehlen();
  }
}

let zeitgeber: ReturnType<typeof setTimeout> | null = null;

/** Abgleich bald starten (fasst schnelle Folgeänderungen zusammen). */
export function anstossen(): void {
  void zaehlen();
  if (zeitgeber) clearTimeout(zeitgeber);
  zeitgeber = setTimeout(() => {
    zeitgeber = null;
    void abgleichen();
  }, 300);
}

/** Beim nächsten Abgleich wieder alles vergleichen (z. B. nach Neuverbindung). */
export function vollerAbgleich(): void {
  vollerAbgleichFaellig = true;
  anstossen();
}

/** Hinweise zu abgelehnten Änderungen löschen. Abgelehnte Neuanlagen bleiben, bis sie korrigiert oder gelöscht sind. */
export async function fehlerVerwerfen(): Promise<void> {
  await db.outbox.filter((e) => !!e.fehler && e.op !== "create").delete();
  await zaehlen();
}

/** Abgelehnte Neuanlage endgültig verwerfen (nur auf Wunsch). */
export async function neuanlageVerwerfen(c: SyncCollection, id: string): Promise<void> {
  await db.transaction("rw", tabelle(c), db.outbox, async () => {
    await db.outbox.where("recordId").equals(id).delete();
    await tabelle(c).delete(id);
  });
  await zaehlen();
}

/** Nur für Tests: Laufzustand zurücksetzen. */
export function _zuruecksetzen(): void {
  laeuft = false;
  nochmal = false;
  laufenderAbgleich = null;
  vollerAbgleichFaellig = true;
  if (zeitgeber) clearTimeout(zeitgeber);
  zeitgeber = null;
}
