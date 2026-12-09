// Tests der Fachregeln: node --test backend/test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const R = require("../pb_hooks/lib/regeln.js");

const saison = { baumnr_max: 270, preis_min: 1, preis_max: 100 };

test("Anfangsstatus: Mitnahme ist sofort geliefert", () => {
  assert.equal(R.anfangsStatus(false), "geliefert");
  assert.equal(R.anfangsStatus(true), "neu");
});

test("Lieferung braucht Baumnummer, Name und Adresse", () => {
  const f = R.pruefeVerkauf({ lieferung: true, baum_nr: 0, name: "", adresse: "" }, saison);
  assert.equal(f.length, 3);
});

test("Gültige Lieferung", () => {
  const f = R.pruefeVerkauf(
    { lieferung: true, baum_nr: 12, name: "Meier", adresse: "Hauptstr. 1, 58791 Werdohl", preis: 39, bezahlart: "bar" },
    saison
  );
  assert.deepEqual(f, []);
});

test("Baumnummer über der Obergrenze wird abgelehnt", () => {
  const f = R.pruefeVerkauf({ lieferung: true, baum_nr: 271, name: "A", adresse: "B" }, saison);
  assert.equal(f.length, 1);
});

test("Mitnahme ohne Name ist in Ordnung, Preis außerhalb nicht", () => {
  assert.deepEqual(R.pruefeVerkauf({ lieferung: false, preis: 30 }, saison), []);
  assert.equal(R.pruefeVerkauf({ lieferung: false, preis: 150 }, saison).length, 1);
});

test("Statuswechsel je Rolle", () => {
  assert.equal(R.pruefeStatuswechsel("neu", "verladen", "fahrer"), null);
  assert.notEqual(R.pruefeStatuswechsel("neu", "verladen", "verkauf"), null);
  assert.equal(R.pruefeStatuswechsel("verladen", "geliefert", "fahrer"), null);
  assert.notEqual(R.pruefeStatuswechsel("verladen", "geliefert", "verkauf"), null);
  assert.equal(R.pruefeStatuswechsel("verladen", "neu", "verkauf"), null);
  assert.notEqual(R.pruefeStatuswechsel("geliefert", "neu", "fahrer"), null);
  assert.equal(R.pruefeStatuswechsel("geliefert", "neu", "admin"), null);
  assert.notEqual(R.pruefeStatuswechsel("neu", "kaputt", "admin"), null);
  assert.equal(R.pruefeStatuswechsel("neu", "neu", "verkauf"), null);
});

test("Fahrer-Zuordnung", () => {
  assert.equal(R.pruefeFahrerAenderung([], ["f1"], "verladen", "fahrer"), null);
  assert.notEqual(R.pruefeFahrerAenderung([], ["f1"], "verladen", "verkauf"), null);
  assert.equal(R.pruefeFahrerAenderung(["f1"], [], "neu", "verkauf"), null);
  assert.equal(R.pruefeFahrerAenderung(["f1"], ["f1"], "verladen", "verkauf"), null);
});

test("Profil: Rolle Verkauf <-> Fahrer selbst wechselbar, Admin nicht", () => {
  const basis = { rolle: "verkauf", fahrer: "", kassengeraet: false };
  assert.equal(R.pruefeProfilAenderung(basis, { ...basis, rolle: "fahrer" }, false), null);
  assert.notEqual(R.pruefeProfilAenderung(basis, { ...basis, rolle: "admin" }, false), null);
  assert.notEqual(R.pruefeProfilAenderung(basis, { ...basis, kassengeraet: true }, false), null);
  const kasse = { ...basis, kassengeraet: true };
  assert.notEqual(R.pruefeProfilAenderung(kasse, { ...kasse, rolle: "fahrer" }, false), null);
  assert.equal(R.pruefeProfilAenderung(kasse, { ...kasse, rolle: "fahrer" }, true), null);
});

test("Folgeänderungen bei Statuswechsel", () => {
  const jetzt = "2026-12-09 12:00:00";
  assert.deepEqual(R.folgeAenderungen("neu", "verladen", {}, jetzt), { zeit_verladen: jetzt });
  assert.deepEqual(R.folgeAenderungen("verladen", "geliefert", {}, jetzt), { zeit_geliefert: jetzt, tour_pos: 0 });
  assert.deepEqual(R.folgeAenderungen("verladen", "neu", {}, jetzt), {
    fahrer: [],
    zeit_verladen: "",
    zeit_geliefert: "",
    tour_pos: 0,
  });
  assert.deepEqual(R.folgeAenderungen("neu", "neu", {}, jetzt), {});
});

test("Bargeld: Vorschlag aufgerundet auf 10 €, Wechselgeld", () => {
  assert.equal(R.vorschlagGeldErhalten(37), 40);
  assert.equal(R.vorschlagGeldErhalten(40), 40);
  assert.equal(R.vorschlagGeldErhalten(0), 0);
  assert.equal(R.wechselgeld(50, 37.5), 12.5);
});
