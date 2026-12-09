import { beforeEach, describe, expect, test } from "vitest";
import { db, type Verkauf } from "./db";
import { _zuruecksetzen, serverSetzen } from "./sync";
import { darf, naviLink, standardNavi, tauschPartner, tourPositionen, verladen, verschieben, zuruecksetzen, zustellen } from "./auslieferung";

const v = (id: string, x: Partial<Verkauf> = {}): Verkauf =>
  ({
    id,
    saison: "s1",
    lfd_nr: 0,
    baum_nr: 0,
    lieferung: true,
    name: id,
    adresse: "Hauptstraße 1, 58791 Werdohl",
    lat: 0,
    lng: 0,
    notiz: "",
    email: "",
    preis: 30,
    bezahlart: "bar",
    geld_erhalten: 30,
    bezahlt: true,
    status: "neu",
    fahrer: [],
    tour_pos: 0,
    zeit_neu: "",
    zeit_verladen: "",
    zeit_geliefert: "",
    online_bestellung: "",
    stammkunde: "",
    geraet: "",
    ...x,
  }) as Verkauf;

beforeEach(async () => {
  _zuruecksetzen();
  serverSetzen(null); // nur lokal, kein Senden
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe("Rechte (gleiche Regeln wie der Server)", () => {
  test("Verkauf darf nicht verladen, Fahrer schon", () => {
    expect(darf("verkauf", "neu", "verladen")).toBe(false);
    expect(darf("fahrer", "neu", "verladen")).toBe(true);
    expect(darf("verkauf", "verladen", "neu")).toBe(true);
    expect(darf("fahrer", "geliefert", "neu")).toBe(false);
  });
});

describe("Verladen und Zustellen (offline)", () => {
  test("Tourreihenfolge fortlaufend nach der höchsten eigenen", async () => {
    expect(tourPositionen(3, 2)).toEqual([3, 4, 5]);
    await db.verkaeufe.bulkPut([v("alt", { status: "verladen", fahrer: ["fA"], tour_pos: 4 }), v("a"), v("b"), v("fremd", { status: "verladen", fahrer: ["fB"], tour_pos: 9 })]);
    await verladen(["a", "b"], "fA");
    const a = await db.verkaeufe.get("a");
    const b = await db.verkaeufe.get("b");
    expect(a?.status).toBe("verladen");
    expect(a?.fahrer).toEqual(["fA"]);
    expect(a?.tour_pos).toBe(5);
    expect(b?.tour_pos).toBe(6);
    expect(await db.outbox.count()).toBe(2);
  });

  test("Zugestellt setzt Zeitpunkt und Tourreihenfolge 0", async () => {
    await db.verkaeufe.put(v("a", { status: "verladen", fahrer: ["fA"], tour_pos: 3 }));
    await zustellen(["a"]);
    const a = await db.verkaeufe.get("a");
    expect(a?.status).toBe("geliefert");
    expect(a?.tour_pos).toBe(0);
    expect(a?.zeit_geliefert).not.toBe("");
  });

  test("Zurück auf neu leert Fahrer und Zeitpunkte", async () => {
    await db.verkaeufe.put(v("a", { status: "verladen", fahrer: ["fA"], tour_pos: 3, zeit_verladen: "x" }));
    await zuruecksetzen(["a"]);
    const a = await db.verkaeufe.get("a");
    expect(a?.status).toBe("neu");
    expect(a?.fahrer).toEqual([]);
    expect(a?.zeit_verladen).toBe("");
  });
});

describe("Tourreihenfolge verschieben", () => {
  test("tauscht mit dem Nachbarn", async () => {
    const liste = [v("x", { tour_pos: 3 }), v("y", { tour_pos: 2 }), v("z", { tour_pos: 1 })];
    expect(tauschPartner(liste, "y", "hoch")?.id).toBe("x");
    expect(tauschPartner(liste, "x", "hoch")).toBeNull();
    await db.verkaeufe.bulkPut(liste);
    await verschieben(liste, "y", "hoch");
    expect((await db.verkaeufe.get("y"))?.tour_pos).toBe(3);
    expect((await db.verkaeufe.get("x"))?.tour_pos).toBe(2);
  });
});

describe("Navigation", () => {
  test("Koordinaten bevorzugt, sonst Adresse", () => {
    expect(naviLink({ lat: 51.25, lng: 7.76, adresse: "x" }, "google")).toContain("destination=51.25%2C7.76");
    expect(naviLink({ lat: 0, lng: 0, adresse: "Am Hagen 1, 58791 Werdohl" }, "apple")).toContain("maps.apple.com/?daddr=Am%20Hagen%201");
  });
  test("Standard je Gerät", () => {
    expect(standardNavi("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("apple");
    expect(standardNavi("Mozilla/5.0 (Linux; Android 15)")).toBe("google");
  });
});
