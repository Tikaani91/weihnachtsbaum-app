// Abfragen auf die lokale Datenbank, als Svelte-Stores (aktualisieren sich automatisch).
import { liveQuery } from "dexie";
import { db, type Saison, type Verkauf } from "./db";

/** Aktive Saison (oder undefined, solange noch nichts abgeglichen ist). */
export const aktiveSaison = liveQuery(async () => (await db.saisons.toArray()).find((s) => s.aktiv) as Saison | undefined);

async function verkaeufeDerSaison(): Promise<Verkauf[]> {
  const s = (await db.saisons.toArray()).find((x) => x.aktiv);
  if (!s) return [];
  return db.verkaeufe.where("saison").equals(s.id).toArray();
}

/** Bäume mit Status "neu", neueste zuerst (Ansicht „Bäume neu“). */
export const baeumeNeu = liveQuery(async () =>
  (await verkaeufeDerSaison())
    .filter((v) => v.status === "neu")
    .sort((a, b) => (b.zeit_neu || "").localeCompare(a.zeit_neu || ""))
);

/** Eigene verladene Bäume, zuletzt verladen oben (Ansicht „Meine Fahrt“). */
export function meineFahrt(fahrerId: string) {
  return liveQuery(async () =>
    (await verkaeufeDerSaison())
      .filter((v) => v.status === "verladen" && (v.fahrer || []).includes(fahrerId))
      .sort((a, b) => (b.tour_pos || 0) - (a.tour_pos || 0))
  );
}

/** Bestand wie die Tabelle „Bestand“ im Google Sheet. */
export const bestand = liveQuery(async () => {
  const s = (await db.saisons.toArray()).find((x) => x.aktiv);
  const v = await verkaeufeDerSaison();
  const verkauft = v.length;
  const lieferung = v.filter((x) => x.lieferung).length;
  const start = s?.startbestand ?? 0;
  return {
    jahr: s?.jahr ?? 0,
    startbestand: start,
    verkauft,
    aufLager: start - verkauft,
    lieferung,
    mitnahme: verkauft - lieferung,
    neu: v.filter((x) => x.status === "neu").length,
    verladen: v.filter((x) => x.status === "verladen").length,
    geliefert: v.filter((x) => x.lieferung && x.status === "geliefert").length,
  };
});

export const fahrerListe = liveQuery(async () => (await db.fahrer.toArray()).sort((a, b) => a.name.localeCompare(b.name)));

/** Alle Verkäufe der aktiven Saison (für Admin-Ansichten). */
export const alleVerkaeufe = liveQuery(() => verkaeufeDerSaison());

export const stammkundenListe = liveQuery(async () =>
  (await db.stammkunden.toArray()).sort((a, b) => String(a.name).localeCompare(String(b.name)))
);

export const strassenAnzahl = liveQuery(() => db.strassen.count());
