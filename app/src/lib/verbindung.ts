// Verbindet Login, Abgleich und Live-Updates mit PocketBase.
import { writable } from "svelte/store";
import type { RecordModel } from "pocketbase";
import { pb, istNetzfehler } from "./pb";
import { allesLoeschen, db, SYNC_COLLECTIONS, type SyncCollection } from "./db";
import { abgleichen, anstossen, serverSetzen, syncZustand, uebernehmen, vollerAbgleich, type Server } from "./sync";
export type { Server };

export type Rolle = "verkauf" | "fahrer" | "admin";

export interface Benutzer {
  id: string;
  email: string;
  name: string;
  rolle: Rolle;
  fahrer: string;
  kassengeraet: boolean;
  freigegeben: boolean;
}

function alsBenutzer(r: RecordModel | null): Benutzer | null {
  if (!r || r.collectionName !== "users") return null;
  return {
    id: r.id,
    email: r.email ?? "",
    name: r.name ?? "",
    rolle: (r.rolle || "verkauf") as Rolle,
    fahrer: r.fahrer ?? "",
    kassengeraet: !!r.kassengeraet,
    freigegeben: !!r.freigegeben,
  };
}

export const benutzer = writable<Benutzer | null>(alsBenutzer(pb.authStore.record));
pb.authStore.onChange((_t, r) => benutzer.set(alsBenutzer(r)));

export const pbServer: Server = {
  angemeldet: () => pb.authStore.isValid,
  anlegen: (c, d) => pb.collection(c).create(d),
  aendern: (c, id, d) => pb.collection(c).update(id, d),
  loeschen: async (c, id) => {
    await pb.collection(c).delete(id);
  },
  eins: async (c, id) => {
    try {
      return await pb.collection(c).getOne(id);
    } catch (err) {
      if (istNetzfehler(err)) throw err;
      return null;
    }
  },
  seit: (c, stand) =>
    pb.collection(c).getFullList({
      filter: stand ? pb.filter("updated >= {:s}", { s: stand }) : "",
      sort: "updated",
      batch: 500,
    }),
  alleIds: async (c) => (await pb.collection(c).getFullList({ fields: "id", batch: 1000 })).map((r) => r.id),
  anmeldungPruefen: async () => {
    if (!pb.authStore.isValid) return false;
    try {
      await pb.collection("users").authRefresh();
      return true;
    } catch (err) {
      if (istNetzfehler(err)) throw err;
      return false;
    }
  },
};

let gestartet = false;
let intervall: ReturnType<typeof setInterval> | null = null;

async function liveUpdatesStarten(): Promise<void> {
  for (const c of SYNC_COLLECTIONS) {
    await pb.collection(c).subscribe("*", async (e) => {
      if (e.action === "delete") {
        const offen = await db.outbox.where("recordId").equals(e.record.id).count();
        if (!offen) await db.table(c).delete(e.record.id);
      } else {
        await uebernehmen(c as SyncCollection, e.record);
      }
    });
  }
  // Nach jeder (Neu-)Verbindung alles nachholen, was in der Zwischenzeit passiert ist
  await pb.realtime.subscribe("PB_CONNECT", () => vollerAbgleich());
}

/** Nach Login bzw. beim App-Start (wenn noch angemeldet) aufrufen. */
export async function starten(): Promise<void> {
  if (gestartet || !pb.authStore.isValid) return;
  gestartet = true;
  serverSetzen(pbServer);

  window.addEventListener("online", () => {
    syncZustand.update((z) => ({ ...z, online: true }));
    vollerAbgleich();
  });
  window.addEventListener("offline", () => syncZustand.update((z) => ({ ...z, online: false })));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") anstossen();
  });
  intervall = setInterval(() => anstossen(), 60_000);

  // Anmeldung auffrischen (liefert auch geänderte Rolle). Offline: mit gespeichertem Stand weiterarbeiten.
  try {
    await pb.collection("users").authRefresh();
  } catch (err) {
    if (!istNetzfehler(err)) {
      // Anmeldung ungültig. Ungesendete Arbeit NIE wegwerfen: dann nur neu anmelden lassen.
      if ((await offeneAenderungen()) > 0 || (await db.verkaeufe.filter((v) => !!v._fehler).count()) > 0) {
        syncZustand.update((z) => ({ ...z, anmeldungNoetig: true }));
      } else {
        await abmelden(true);
        return;
      }
    }
  }
  await abgleichen();
  liveUpdatesStarten().catch(() => {
    /* ohne Netz: wird über PB_CONNECT/online nachgeholt */
  });
}

/** Neues Konto anlegen (wartet danach auf Freigabe durch einen Admin) und gleich anmelden. */
export async function registrieren(name: string, email: string, passwort: string): Promise<void> {
  await pb.collection("users").create({ name: name.trim(), email: email.trim(), password: passwort, passwordConfirm: passwort });
  await anmelden(email.trim(), passwort);
}

/** Beim Server nachfragen, ob das Konto inzwischen freigegeben ist. */
export async function freigabePruefen(): Promise<boolean> {
  await pb.collection("users").authRefresh();
  const frei = !!pb.authStore.record?.freigegeben;
  if (frei) vollerAbgleich();
  return frei;
}

export async function anmelden(email: string, passwort: string): Promise<void> {
  await pb.collection("users").authWithPassword(email, passwort);
  syncZustand.update((z) => ({ ...z, anmeldungNoetig: false, meldung: "" }));
  if (gestartet) await abgleichen();
  else await starten();
}

/** Ungesendete oder abgelehnte Änderungen – vor dem Abmelden warnen. */
export async function offeneAenderungen(): Promise<number> {
  return db.outbox.count();
}

export async function abmelden(ohneRueckfrage = false): Promise<boolean> {
  if (!ohneRueckfrage) {
    const offen = await offeneAenderungen();
    if (
      offen > 0 &&
      !confirm(`${offen} Änderung(en) sind noch nicht beim Server angekommen und gehen beim Abmelden verloren. Trotzdem abmelden?`)
    ) {
      return false;
    }
  }
  try {
    await pb.realtime.unsubscribe();
  } catch {
    /* egal */
  }
  if (intervall) clearInterval(intervall);
  intervall = null;
  gestartet = false;
  serverSetzen(null);
  pb.authStore.clear();
  await allesLoeschen(); // Kundendaten nicht auf dem Gerät lassen
  return true;
}

/**
 * Eigenen Fahrernamen eintragen und sich selbst zuordnen (nur online).
 * Gibt es den Namen schon (Groß/Klein egal), wird der vorhandene gewählt.
 */
export async function fahrerAnlegenUndWaehlen(name: string): Promise<void> {
  const sauber = name.trim().replace(/\s+/g, " ");
  if (sauber.length < 2) throw new Error("Bitte einen Namen mit mindestens 2 Zeichen eingeben.");
  const vorhanden = (await db.fahrer.toArray()).find((f) => f.name.toLowerCase() === sauber.toLowerCase());
  let id = vorhanden?.id;
  if (!id) {
    const neu = await pb.collection("fahrer").create({ name: sauber, aktiv: true });
    await uebernehmen("fahrer", neu);
    id = neu.id;
  }
  await profilAendern({ fahrer: id });
}

/** Eigenes Profil ändern (nur online möglich). */
export async function profilAendern(daten: Partial<Pick<Benutzer, "rolle" | "fahrer">>): Promise<void> {
  const id = pb.authStore.record?.id;
  if (!id) return;
  const neu = await pb.collection("users").update(id, daten);
  pb.authStore.save(pb.authStore.token, neu);
}
