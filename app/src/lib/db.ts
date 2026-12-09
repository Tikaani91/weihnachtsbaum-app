// Lokale Datenbank auf dem Gerät (IndexedDB über Dexie).
// Alle Ansichten lesen nur von hier – so funktioniert die App auch ohne Netz.
import Dexie, { type Table } from "dexie";

export type Status = "neu" | "verladen" | "geliefert";

export interface Basis {
  id: string;
  created?: string;
  updated?: string;
  [feld: string]: unknown;
}

export interface Verkauf extends Basis {
  saison: string;
  lfd_nr: number;
  baum_nr: number;
  lieferung: boolean;
  name: string;
  adresse: string;
  lat: number;
  lng: number;
  notiz: string;
  email: string;
  preis: number;
  bezahlart: "" | "bar" | "karte";
  geld_erhalten: number;
  bezahlt: boolean;
  status: Status;
  fahrer: string[];
  tour_pos: number;
  zeit_neu: string;
  zeit_verladen: string;
  zeit_geliefert: string;
  online_bestellung: string;
  stammkunde: string;
  geraet: string;
}

export interface Saison extends Basis {
  jahr: number;
  aktiv: boolean;
  startbestand: number;
  baumnr_max: number;
  preis_min: number;
  preis_max: number;
  plz: string;
  ort: string;
  sumup_affiliate_key?: string;
}

export interface Fahrer extends Basis {
  name: string;
  aktiv: boolean;
}

export interface OutboxEintrag {
  nr?: number;
  collection: SyncCollection;
  recordId: string;
  op: "create" | "update" | "delete";
  daten: Record<string, unknown>;
  erstellt: string;
  fehler?: string;
}

export interface Meta {
  schluessel: string;
  wert: string;
}

/** Collections, die auf das Gerät gespiegelt werden (Reihenfolge = Abgleich-Reihenfolge). */
export const SYNC_COLLECTIONS = [
  "saisons",
  "fahrer",
  "strassen",
  "stammkunden",
  "online_bestellungen",
  "verkaeufe",
] as const;
export type SyncCollection = (typeof SYNC_COLLECTIONS)[number];

class WbDb extends Dexie {
  verkaeufe!: Table<Verkauf, string>;
  saisons!: Table<Saison, string>;
  fahrer!: Table<Fahrer, string>;
  strassen!: Table<Basis, string>;
  stammkunden!: Table<Basis, string>;
  online_bestellungen!: Table<Basis, string>;
  outbox!: Table<OutboxEintrag, number>;
  meta!: Table<Meta, string>;

  constructor() {
    // Tests können je simuliertem Gerät eine eigene IndexedDB-Instanz vorgeben
    const optionen = (globalThis as { __wbDbOptionen?: ConstructorParameters<typeof Dexie>[1] }).__wbDbOptionen;
    super("weihnachtsbaum", optionen);
    this.version(1).stores({
      verkaeufe: "id, saison, status, baum_nr, updated",
      saisons: "id, jahr",
      fahrer: "id, name",
      strassen: "id, name",
      stammkunden: "id, name",
      online_bestellungen: "id, zeitstempel",
      outbox: "++nr, collection, recordId",
      meta: "schluessel",
    });
  }
}

export const db = new WbDb();

export function tabelle(c: SyncCollection): Table<Basis, string> {
  return db.table(c);
}

/** Löscht alle lokalen Daten (beim Abmelden). */
export async function allesLoeschen(): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}
