// Mehrgeräte-Test gegen einen ECHTEN PocketBase-Server (Abnahmekriterium 2 im Lastenheft).
// Jedes "Gerät" hat eine eigene lokale Datenbank, eine eigene Anmeldung und kann offline gehen.
//
// Läuft nur, wenn PB_URL, PB_SU_EMAIL und PB_SU_PASS gesetzt sind (in der CI und lokal von Hand):
//   PB_URL=http://127.0.0.1:8099 PB_SU_EMAIL=... PB_SU_PASS=... npx vitest run src/integration
// NIE gegen den Produktiv-Server laufen lassen – der Test legt Benutzer und Verkäufe an.
import { beforeAll, describe, expect, test, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { BaseAuthStore, ClientResponseError } from "pocketbase";

const PB_URL = process.env.PB_URL;
const SU_EMAIL = process.env.PB_SU_EMAIL;
const SU_PASS = process.env.PB_SU_PASS;
const aktiv = !!(PB_URL && SU_EMAIL && SU_PASS);
const PW = "Test-Passwort-123";
const lauf = Math.random().toString(36).slice(2, 8);

async function api(method: string, pfad: string, token: string | null, body?: unknown) {
  const r = await fetch(PB_URL + pfad, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${pfad}: ${r.status} ${JSON.stringify(d)}`);
  return d;
}

/** Ein simuliertes Handy: eigene Module (eigene IndexedDB, eigener PocketBase-Client). */
async function geraet(email: string) {
  vi.resetModules();
  (globalThis as Record<string, unknown>).__wbDbOptionen = { indexedDB: new IDBFactory(), IDBKeyRange };
  (globalThis as Record<string, unknown>).__wbPbUrl = PB_URL;
  const sync = await import("../lib/sync");
  const { db } = await import("../lib/db");
  const { pb } = await import("../lib/pb");
  const { pbServer } = await import("../lib/verbindung");
  const auslieferung = await import("../lib/auslieferung");
  const baumnummern = await import("../lib/baumnummern");
  const erfassung = await import("../lib/erfassung");

  pb.authStore = new BaseAuthStore(); // jede Instanz mit eigener Anmeldung
  await pb.collection("users").authWithPassword(email, PW);

  let offline = false;
  const netz = () => {
    if (offline) throw new ClientResponseError({ status: 0, response: { message: "offline" } });
  };
  const server = Object.fromEntries(
    Object.entries(pbServer).map(([k, f]) => [
      k,
      k === "angemeldet"
        ? f
        : async (...a: unknown[]) => {
            netz();
            return (f as (...x: unknown[]) => unknown)(...a);
          },
    ])
  ) as typeof pbServer;
  sync.serverSetzen(server);

  const saisonId = async () => (await db.saisons.toArray()).find((s) => s.aktiv)!.id;

  return {
    db,
    pb,
    sync,
    auslieferung,
    fahrerId: (pb.authStore.record?.fahrer as string) || "",
    setOffline: (o: boolean) => (offline = o),
    abgleichen: () => sync.abgleichen(),
    saisonId,
    /** Lieferung erfassen wie im Formular: Vorrat auffüllen (wenn online), Baumnummer aus dem Vorrat. */
    async lieferung(name: string) {
      const s = await saisonId();
      if (!offline) await baumnummern.auffuellen(s, email);
      const vorschlag = erfassung.baumnummerVorschlag(await baumnummern.vorrat(s), await baumnummern.belegteNummern(s), 1_000_000);
      const id = await sync.anlegen("verkaeufe", {
        saison: s, lieferung: true, baum_nr: vorschlag.nummer, name, adresse: `${name}weg 1, 58791 Werdohl`,
        preis: 40, bezahlart: "bar", geld_erhalten: 40, bezahlt: true, zeit_neu: new Date().toISOString(),
      });
      await baumnummern.verbrauchen(s, vorschlag.nummer);
      return { id, nummer: vorschlag.nummer, vorlaeufig: vorschlag.vorlaeufig };
    },
    vorratAuffuellen: async () => baumnummern.auffuellen(await saisonId(), email),
    /** Freie Nummer aus dem eigenen Vorrat (wie der Vorschlag im Formular). */
    async freieNummer() {
      const s = await saisonId();
      await baumnummern.auffuellen(s, email);
      return erfassung.baumnummerVorschlag(await baumnummern.vorrat(s), await baumnummern.belegteNummern(s), 1_000_000).nummer;
    },
  };
}

type Geraet = Awaited<ReturnType<typeof geraet>>;

describe.skipIf(!aktiv)("Mehrere Geräte gegen echten Server", () => {
  let su = "";
  let kasseA: Geraet, kasseB: Geraet, fahrerA: Geraet, fahrerB: Geraet;
  let fA = "", fB = "";

  const serverVerkauf = (id: string) => api("GET", `/api/collections/verkaeufe/records/${id}`, su);

  beforeAll(async () => {
    su = (await api("POST", "/api/collections/_superusers/auth-with-password", null, { identity: SU_EMAIL, password: SU_PASS })).token;
    // Genug Platz für Baumnummern in der Testsaison
    const saison = (await api("GET", "/api/collections/saisons/records?filter=aktiv%3Dtrue", su)).items[0];
    await api("PATCH", `/api/collections/saisons/records/${saison.id}`, su, { baumnr_max: 1_000_000, preis_max: 1000 });
    fA = (await api("POST", "/api/collections/fahrer/records", su, { name: `Test-A-${lauf}`, aktiv: true })).id;
    fB = (await api("POST", "/api/collections/fahrer/records", su, { name: `Test-B-${lauf}`, aktiv: true })).id;
    for (const [n, rolle, fahrer] of [["ka", "verkauf", ""], ["kb", "verkauf", ""], ["fa", "fahrer", fA], ["fb", "fahrer", fB]]) {
      await api("POST", "/api/collections/users/records", su, {
        email: `${n}-${lauf}@test.local`, password: PW, passwordConfirm: PW, rolle, fahrer, verified: true,
      });
    }
    kasseA = await geraet(`ka-${lauf}@test.local`);
    kasseB = await geraet(`kb-${lauf}@test.local`);
    fahrerA = await geraet(`fa-${lauf}@test.local`);
    fahrerB = await geraet(`fb-${lauf}@test.local`);
    for (const g of [kasseA, kasseB, fahrerA, fahrerB]) await g.abgleichen();
  }, 60_000);

  test("Zwei Kassen erfassen je 5 Lieferungen offline – nach dem Abgleich alle da, keine doppelte Nummer", async () => {
    await kasseA.vorratAuffuellen();
    await kasseB.vorratAuffuellen();
    kasseA.setOffline(true);
    kasseB.setOffline(true);

    const neu: { id: string; nummer: number; vorlaeufig: boolean }[] = [];
    for (let i = 0; i < 5; i++) {
      neu.push(await kasseA.lieferung(`A${i}-${lauf}`));
      neu.push(await kasseB.lieferung(`B${i}-${lauf}`));
    }
    expect(neu.every((n) => !n.vorlaeufig)).toBe(true); // alle Nummern aus dem reservierten Vorrat
    expect(new Set(neu.map((n) => n.nummer)).size).toBe(10);

    await kasseA.abgleichen(); // offline: nichts passiert
    expect(await kasseA.db.outbox.count()).toBe(5);

    kasseA.setOffline(false);
    kasseB.setOffline(false);
    await kasseA.abgleichen();
    await kasseB.abgleichen();
    await kasseA.abgleichen(); // holt die Verkäufe von Kasse B

    for (const n of neu) {
      const v = await serverVerkauf(n.id);
      expect(v.baum_nr).toBe(n.nummer);
      expect(v.status).toBe("neu");
    }
    expect(await kasseA.db.outbox.count()).toBe(0);
    expect(await kasseB.db.outbox.count()).toBe(0);
    const aufA = await kasseA.db.verkaeufe.where("id").anyOf(neu.map((n) => n.id)).count();
    expect(aufA).toBe(10);
  }, 60_000);

  test("Zwei Fahrer verladen denselben Baum offline – der Erste gewinnt, nichts geht kaputt", async () => {
    const baum = await kasseA.lieferung(`Doppel-${lauf}`);
    await kasseA.abgleichen();
    await fahrerA.abgleichen();
    await fahrerB.abgleichen();

    fahrerA.setOffline(true);
    fahrerB.setOffline(true);
    await fahrerA.auslieferung.verladen([baum.id], fahrerA.fahrerId);
    await fahrerB.auslieferung.verladen([baum.id], fahrerB.fahrerId);
    fahrerA.setOffline(false);
    fahrerB.setOffline(false);
    await fahrerA.abgleichen();
    await fahrerB.abgleichen();

    const v = await serverVerkauf(baum.id);
    expect(v.status).toBe("verladen");
    expect(v.fahrer).toEqual([fA]);
    // Fahrer B: Hinweis "abgelehnt", sein Gerät zeigt wieder den Server-Stand
    expect((await fahrerB.db.verkaeufe.get(baum.id))?.fahrer).toEqual([fA]);
    const fehler = await fahrerB.db.outbox.filter((e) => !!e.fehler).toArray();
    expect(fehler[0]?.fehler).toContain("anderen Fahrer");
  }, 60_000);

  test("Gleichzeitige Änderungen an verschiedenen Feldern werden zusammengeführt", async () => {
    const baum = await kasseA.lieferung(`Merge-${lauf}`);
    await kasseA.abgleichen();
    await fahrerA.abgleichen();

    kasseA.setOffline(true);
    fahrerA.setOffline(true);
    await kasseA.sync.aendern("verkaeufe", baum.id, { notiz: "Garage" });
    await fahrerA.auslieferung.verladen([baum.id], fahrerA.fahrerId);
    kasseA.setOffline(false);
    fahrerA.setOffline(false);
    await fahrerA.abgleichen();
    await kasseA.abgleichen();

    const v = await serverVerkauf(baum.id);
    expect(v.status).toBe("verladen");
    expect(v.notiz).toBe("Garage");
    expect((await kasseA.db.verkaeufe.get(baum.id))?.status).toBe("verladen");
  }, 60_000);

  test("Zustellen offline, andere Geräte sehen es nach dem Abgleich", async () => {
    const baum = await kasseB.lieferung(`Zustell-${lauf}`);
    await kasseB.abgleichen();
    await fahrerB.abgleichen();
    await fahrerB.auslieferung.verladen([baum.id], fahrerB.fahrerId);
    await fahrerB.abgleichen();

    fahrerB.setOffline(true);
    await fahrerB.auslieferung.zustellen([baum.id]);
    expect((await fahrerB.db.verkaeufe.get(baum.id))?.status).toBe("geliefert");
    fahrerB.setOffline(false);
    await fahrerB.abgleichen();
    await kasseB.abgleichen();

    const v = await serverVerkauf(baum.id);
    expect(v.status).toBe("geliefert");
    expect(v.zeit_geliefert).not.toBe("");
    expect((await kasseB.db.verkaeufe.get(baum.id))?.status).toBe("geliefert");
  }, 60_000);

  test("Doppelt vergebene Nummer: Verkauf bleibt erhalten, wird korrigiert und dann angenommen", async () => {
    const belegt = await kasseB.lieferung(`Belegt-${lauf}`);
    await kasseB.abgleichen();

    // Kasse A tippt (ohne den Stand von B zu kennen) dieselbe Nummer von Hand ein
    const s = await kasseA.saisonId();
    const id = await kasseA.sync.anlegen("verkaeufe", {
      saison: s, lieferung: true, baum_nr: belegt.nummer, name: `Kollision-${lauf}`, adresse: "Testweg 2, 58791 Werdohl",
      preis: 35, bezahlart: "bar", geld_erhalten: 40, bezahlt: true,
    });
    await kasseA.abgleichen();
    const lokal = await kasseA.db.verkaeufe.get(id);
    expect(lokal?._fehler).toBeTruthy();
    await expect(serverVerkauf(id)).rejects.toThrow(/404/);

    const korrektur = await kasseA.freieNummer();
    await kasseA.sync.aendern("verkaeufe", id, { baum_nr: korrektur });
    await kasseA.abgleichen();
    const v = await serverVerkauf(id);
    expect(v.baum_nr).toBe(korrektur);
    expect(v.name).toBe(`Kollision-${lauf}`);
    expect((await kasseA.db.verkaeufe.get(id))?._fehler).toBeFalsy();
  }, 60_000);
});
