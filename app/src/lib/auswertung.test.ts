import { describe, expect, test } from "vitest";
import type { Fahrer, Verkauf } from "./db";
import { csv, filtern, jeFahrer, kennzahlen, statusVerteilung, verkaeufeCsv } from "./auswertung";

const v = (x: Partial<Verkauf>): Verkauf =>
  ({
    id: "x", saison: "s", lfd_nr: 0, baum_nr: 0, lieferung: true, name: "", adresse: "", lat: 0, lng: 0, notiz: "",
    email: "", preis: 0, bezahlart: "bar", geld_erhalten: 0, bezahlt: true, status: "neu", fahrer: [], tour_pos: 0,
    zeit_neu: "", zeit_verladen: "", zeit_geliefert: "", online_bestellung: "", stammkunde: "", geraet: "", ...x,
  }) as Verkauf;

const fahrer: Fahrer[] = [
  { id: "a", name: "Anna", aktiv: true },
  { id: "b", name: "Ben", aktiv: true },
];

const daten = [
  v({ id: "1", lfd_nr: 1, baum_nr: 1, name: "Meier", preis: 40, status: "geliefert", fahrer: ["a"] }),
  v({ id: "2", lfd_nr: 2, baum_nr: 2, name: "Schulz", preis: 45, bezahlart: "karte", status: "geliefert", fahrer: ["a"] }),
  v({ id: "3", lfd_nr: 3, baum_nr: 3, name: "Weber", preis: 35, status: "verladen", fahrer: ["b"] }),
  v({ id: "4", lfd_nr: 4, baum_nr: 4, name: "Fischer", adresse: "Kleinhammer 3", preis: 30, status: "neu", bezahlt: false }),
  v({ id: "5", lfd_nr: 5, lieferung: false, preis: 25.5, status: "geliefert" }),
];

describe("Auswertungen", () => {
  test("Fahrerwertung und Beladung", () => {
    expect(jeFahrer(daten, fahrer, "geliefert")).toEqual([{ schluessel: "a", name: "Anna", anzahl: 2 }]);
    expect(jeFahrer(daten, fahrer, "verladen")).toEqual([{ schluessel: "b", name: "Ben", anzahl: 1 }]);
  });
  test("Status nur für Lieferungen", () => {
    expect(statusVerteilung(daten).map((b) => b.anzahl)).toEqual([1, 1, 2]);
  });
  test("Kennzahlen", () => {
    expect(kennzahlen(daten)).toEqual({ verkauft: 5, lieferung: 4, mitnahme: 1, umsatz: 175.5, bar: 130.5, karte: 45, offenBezahlt: 1 });
  });
});

describe("Übersicht filtern", () => {
  test("Suche nach Name, Adresse, Nummer", () => {
    expect(filtern(daten, "mei", "alle").map((x) => x.id)).toEqual(["1"]);
    expect(filtern(daten, "kleinham", "alle").map((x) => x.id)).toEqual(["4"]);
    expect(filtern(daten, "3", "alle").map((x) => x.id)).toEqual(["3"]);
  });
  test("Filter und Sortierung (neueste zuerst)", () => {
    expect(filtern(daten, "", "geliefert").map((x) => x.id)).toEqual(["2", "1"]);
    expect(filtern(daten, "", "mitnahme").map((x) => x.id)).toEqual(["5"]);
    expect(filtern(daten, "", "alle")[0].id).toBe("5");
  });
});

describe("CSV", () => {
  test("Excel-freundlich: BOM, Semikolon, Anführungszeichen", () => {
    const t = csv(["A", "B"], [["x;y", 'sagt "hi"']]);
    expect(t.startsWith("﻿A;B\r\n")).toBe(true);
    expect(t).toContain('"x;y";"sagt ""hi"""');
  });
  test("Verkäufe mit Fahrernamen und Dezimalkomma", () => {
    const t = verkaeufeCsv(daten, fahrer);
    expect(t).toContain("Anna");
    expect(t).toContain("25,5");
    expect(t.split("\r\n").length).toBe(7); // Kopf + 5 + leere letzte Zeile
  });
});
