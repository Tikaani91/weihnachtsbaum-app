// Tests für den Offline-Abgleich mit einem nachgebauten Server (kein Netz nötig).
import { beforeEach, describe, expect, test } from "vitest";
import { ClientResponseError } from "pocketbase";
import { get } from "svelte/store";
import regeln from "@regeln";
import { db, type Basis, type SyncCollection } from "./db";
import { abgleichen, aendern, anlegen, loeschen, serverSetzen, syncZustand, _zuruecksetzen, type Server } from "./sync";

const fehler = (status: number, message = "Fehler") => new ClientResponseError({ status, response: { message, data: {} } });

/** Server im Speicher, der sich wie PocketBase verhält (inkl. "updated"-Zeitstempel). */
class TestServer implements Server {
  daten = new Map<string, Map<string, Basis>>();
  offline = false;
  ablehnen: ((c: string, d: Record<string, unknown>) => string | null) | null = null;
  uhr = 0;

  private tab(c: string) {
    if (!this.daten.has(c)) this.daten.set(c, new Map());
    return this.daten.get(c)!;
  }
  private zeit() {
    return `2026-12-09 12:00:${String(++this.uhr).padStart(2, "0")}.000Z`;
  }
  private netz() {
    if (this.offline) throw fehler(0, "offline");
  }
  angemeldet() {
    return true;
  }
  async anlegen(c: SyncCollection, d: Record<string, unknown>) {
    this.netz();
    const grund = this.ablehnen?.(c, d);
    if (grund) throw fehler(400, grund);
    if (this.tab(c).has(d.id as string)) throw fehler(400, "id existiert");
    const z = this.zeit();
    const r = { ...d, created: z, updated: z } as Basis;
    this.tab(c).set(r.id, r);
    return { ...r, collectionName: c };
  }
  async aendern(c: SyncCollection, id: string, d: Record<string, unknown>) {
    this.netz();
    const alt = this.tab(c).get(id);
    if (!alt) throw fehler(404, "nicht gefunden");
    const grund = this.ablehnen?.(c, { ...alt, ...d });
    if (grund) throw fehler(403, grund);
    const r = { ...alt, ...d, updated: this.zeit() } as Basis;
    this.tab(c).set(id, r);
    return r;
  }
  async loeschen(c: SyncCollection, id: string) {
    this.netz();
    this.tab(c).delete(id);
  }
  async eins(c: SyncCollection, id: string) {
    this.netz();
    return this.tab(c).get(id) ?? null;
  }
  async seit(c: SyncCollection, stand: string) {
    this.netz();
    return [...this.tab(c).values()]
      .filter((r) => !stand || (r.updated as string) >= stand)
      .sort((a, b) => (a.updated as string).localeCompare(b.updated as string));
  }
  async alleIds(c: SyncCollection) {
    this.netz();
    return [...this.tab(c).keys()];
  }
  /** Änderung durch ein anderes Gerät */
  fremd(c: string, r: Record<string, unknown>) {
    this.tab(c).set(r.id as string, { ...r, updated: this.zeit() } as Basis);
  }
}

let server: TestServer;

beforeEach(async () => {
  _zuruecksetzen();
  await Promise.all(db.tables.map((t) => t.clear()));
  server = new TestServer();
  serverSetzen(server);
});

describe("Offline-Abgleich", () => {
  test("Offline angelegt, später gesendet", async () => {
    server.offline = true;
    const id = await anlegen("verkaeufe", { lieferung: false, preis: 30 });
    expect((await db.verkaeufe.get(id))?.preis).toBe(30);
    expect((await db.verkaeufe.get(id))?._lokal).toBe(true);

    await abgleichen();
    expect(get(syncZustand).online).toBe(false);
    expect(get(syncZustand).offen).toBe(1);

    server.offline = false;
    await abgleichen();
    expect(server.daten.get("verkaeufe")?.get(id)?.preis).toBe(30);
    expect((await db.verkaeufe.get(id))?._lokal).toBeUndefined();
    expect(get(syncZustand).offen).toBe(0);
  });

  test("Mehrere Änderungen offline kommen in der richtigen Reihenfolge an", async () => {
    server.offline = true;
    const id = await anlegen("verkaeufe", { lieferung: true, status: "neu" });
    await aendern("verkaeufe", id, { status: "verladen" });
    await aendern("verkaeufe", id, { status: "geliefert" });
    server.offline = false;
    await abgleichen();
    expect(server.daten.get("verkaeufe")?.get(id)?.status).toBe("geliefert");
  });

  test("Änderungen anderer Geräte werden geholt", async () => {
    server.fremd("verkaeufe", { id: "fremd1", name: "Kunde X", status: "neu" });
    await abgleichen();
    expect((await db.verkaeufe.get("fremd1"))?.name).toBe("Kunde X");

    server.fremd("verkaeufe", { id: "fremd1", name: "Kunde X", status: "verladen" });
    await abgleichen();
    expect((await db.verkaeufe.get("fremd1"))?.status).toBe("verladen");
  });

  test("Eigene ungesendete Änderung wird nicht vom Server-Stand überschrieben", async () => {
    server.fremd("verkaeufe", { id: "v1", status: "neu", name: "A" });
    await abgleichen();
    server.offline = true;
    await aendern("verkaeufe", "v1", { status: "verladen" });
    server.offline = false;
    server.fremd("verkaeufe", { id: "v1", status: "neu", name: "A geändert" });
    // erst holen ohne senden wäre der Konfliktfall; abgleichen sendet zuerst -> eigene Änderung gewinnt
    await abgleichen();
    const lokal = await db.verkaeufe.get("v1");
    expect(lokal?.status).toBe("verladen");
    expect(server.daten.get("verkaeufe")?.get("v1")?.status).toBe("verladen");
  });

  test("Abgelehnte Änderung: Hinweis und Server-Stand wiederhergestellt", async () => {
    server.fremd("verkaeufe", { id: "v2", status: "neu" });
    await abgleichen();
    server.ablehnen = (_c, d) => (d.status === "verladen" ? "Nur Fahrer dürfen Bäume verladen." : null);
    await aendern("verkaeufe", "v2", { status: "verladen" });
    await abgleichen();
    expect((await db.verkaeufe.get("v2"))?.status).toBe("neu");
    expect(get(syncZustand).fehler).toBe(1);
    const e = await db.outbox.toArray();
    expect(e[0].fehler).toContain("Nur Fahrer");
  });

  test("Doppelt gesendetes Anlegen (Antwort verloren) wird als Änderung behandelt", async () => {
    const id = await anlegen("stammkunden", { name: "Meier" });
    // Server hat es schon, aber das Gerät weiß es nicht
    server.fremd("stammkunden", { id, name: "Meier" });
    await aendern("stammkunden", id, { notiz: "Garage" });
    await abgleichen();
    expect(server.daten.get("stammkunden")?.get(id)?.notiz).toBe("Garage");
    expect(get(syncZustand).fehler).toBe(0);
  });

  test("Auf dem Server gelöschte Datensätze verschwinden beim vollen Abgleich", async () => {
    server.fremd("verkaeufe", { id: "weg", status: "neu" });
    await abgleichen();
    expect(await db.verkaeufe.get("weg")).toBeTruthy();
    server.daten.get("verkaeufe")!.delete("weg");
    serverSetzen(server); // voller Abgleich wie nach Neuverbindung
    await abgleichen();
    expect(await db.verkaeufe.get("weg")).toBeUndefined();
  });

  test("Lokal gelöscht wird auf dem Server gelöscht", async () => {
    server.fremd("verkaeufe", { id: "del", status: "neu" });
    await abgleichen();
    await loeschen("verkaeufe", "del");
    await abgleichen();
    expect(server.daten.get("verkaeufe")?.has("del")).toBe(false);
  });
});

describe("Gemeinsame Regeln aus dem Backend", () => {
  test("sind in der App nutzbar", () => {
    expect(regeln.vorschlagGeldErhalten(37)).toBe(40);
    expect(regeln.pruefeStatuswechsel("neu", "verladen", "verkauf")).not.toBeNull();
  });
});
