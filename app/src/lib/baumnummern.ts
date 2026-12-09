// Vorrat an reservierten Baumnummern je Gerät, damit auch ohne Netz eindeutige Nummern vergeben werden.
// Der Server vergibt Blöcke über POST /api/wb/baumnummern (siehe backend/pb_hooks/main.pb.js).
import { db } from "./db";
import { pb } from "./pb";

const MINDESTVORRAT = 3;
const BLOCK = 5;

const schluessel = (saisonId: string) => "baumnr_vorrat_" + saisonId;

export async function vorrat(saisonId: string): Promise<number[]> {
  const m = await db.meta.get(schluessel(saisonId));
  return m ? (JSON.parse(m.wert) as number[]) : [];
}

async function speichern(saisonId: string, liste: number[]): Promise<void> {
  await db.meta.put({ schluessel: schluessel(saisonId), wert: JSON.stringify([...new Set(liste)].sort((a, b) => a - b)) });
}

/** Alle Baumnummern, die auf diesem Gerät bekannt vergeben sind. */
export async function belegteNummern(saisonId: string): Promise<Set<number>> {
  const v = await db.verkaeufe.where("saison").equals(saisonId).toArray();
  return new Set(v.map((x) => x.baum_nr).filter((n) => n > 0));
}

/** Vorrat auffüllen, wenn er knapp wird (nur mit Netz; Fehler werden ignoriert). */
export async function auffuellen(saisonId: string, geraet: string): Promise<void> {
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || !pb.authStore.isValid) return;
  const belegt = await belegteNummern(saisonId);
  const frei = (await vorrat(saisonId)).filter((n) => !belegt.has(n));
  if (frei.length >= MINDESTVORRAT) return;
  try {
    const r = await pb.send<{ saison: string; nummern: number[] }>("/api/wb/baumnummern", {
      method: "POST",
      body: { anzahl: BLOCK, geraet },
    });
    if (r.saison === saisonId) await speichern(saisonId, [...frei, ...r.nummern]);
  } catch {
    /* offline oder keine Nummern mehr – dann Vorschlag "vorläufig" */
  }
}

/** Nummer aus dem Vorrat nehmen (nach dem Speichern). */
export async function verbrauchen(saisonId: string, nummer: number): Promise<void> {
  const liste = await vorrat(saisonId);
  if (liste.includes(nummer)) await speichern(saisonId, liste.filter((n) => n !== nummer));
}
