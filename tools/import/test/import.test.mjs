// Tests des Import-Werkzeugs: node --test tools/import/test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { objekteLesen, trennzeichen, zeilenLesen } from "../csv.mjs";
import { janein, onlineBestellung, stammkunde, strasse, verkaeufePlanen, zahl, zeitpunkt } from "../abbildung.mjs";

const beispiel = (d) => readFileSync(new URL(`../beispiel/${d}`, import.meta.url), "utf8");

test("CSV: Anführungszeichen, Kommas und Zeilenumbrüche in Feldern, BOM", () => {
  const z = zeilenLesen('﻿A,B\r\n"x, y","sagt ""hi""\nzweite Zeile"\r\n');
  assert.deepEqual(z, [["A", "B"], ["x, y", 'sagt "hi"\nzweite Zeile']]);
});

test("CSV: Trennzeichen erkennen (Google = Komma, Excel = Semikolon)", () => {
  assert.equal(trennzeichen("a,b,c\n"), ",");
  assert.equal(trennzeichen("a;b;c\n"), ";");
  assert.deepEqual(objekteLesen("Name;Notiz\nMeier;Garage\n"), [{ name: "Meier", notiz: "Garage" }]);
});

test("Werte: Ja/Nein, Beträge, Zeitpunkte (deutsche Zeit -> UTC)", () => {
  assert.equal(janein("TRUE"), true);
  assert.equal(janein("NEIN"), false);
  assert.equal(zahl("39,00 €"), 39);
  assert.equal(zahl("€40.50"), 40.5);
  assert.equal(zahl("1.234,50"), 1234.5);
  assert.equal(zahl(""), 0);
  assert.equal(zeitpunkt("06.12.2025 09:00:00"), "2025-12-06T08:00:00.000Z"); // Winterzeit +1
  assert.equal(zeitpunkt("15.07.2025 12:00"), "2025-07-15T10:00:00.000Z"); // Sommerzeit +2
  assert.equal(zeitpunkt(""), "");
  assert.equal(zeitpunkt("Quatsch"), "");
});

test("Straßen, Stammkunden, Online-Bestellungen aus den Beispieldateien", () => {
  const s = objekteLesen(beispiel("StrassendatenWerdohl.csv")).map((o) => strasse(o, "58791", "Werdohl"));
  assert.equal(s.length, 3);
  assert.deepEqual(s[2], { name: "Kleinhammer", stadtteil: "Kleinhammer", plz: "58791", ort: "Werdohl" });

  const k = objekteLesen(beispiel("Stammkunden_Daten.csv")).map(stammkunde);
  assert.deepEqual(k[0], { name: "Beispiel", adresse: "Hauptstraße 5, 58791 Werdohl", email: "beispiel@example.org", notiz: "Carport" });

  const b = onlineBestellung(objekteLesen(beispiel("Formularantworten.csv"))[0]);
  assert.equal(b.zeitstempel, "2025-12-05T09:15:00.000Z");
  assert.equal(b.adresse, "Kleinhammer 2, 58791 Werdohl");
});

test("Verkäufe: Umwandlung, Mitnahme, doppelte Baumnummer, leere Zeilen", () => {
  const plan = verkaeufePlanen(objekteLesen(beispiel("Datenaufnahme.csv")));
  assert.equal(plan.datensaetze.length, 4); // leere Zeile übersprungen
  const [a1, a2, a3, a4] = plan.datensaetze;

  assert.equal(a1.baum_nr, 1);
  assert.equal(a1.preis, 39);
  assert.equal(a1.geld_erhalten, 40);
  assert.equal(a1.bezahlt, true);
  assert.equal(a1.status, "geliefert");
  assert.deepEqual(a1._fahrer, ["Fahrer X", "Fahrer Y"]);
  assert.equal(a1.zeit_geliefert, "2025-12-06T11:30:00.000Z");

  assert.equal(a2.bezahlart, "karte");
  assert.equal(a2.bezahlt, true); // Karte gilt als bezahlt
  assert.equal(a2.tour_pos, 1);

  assert.equal(a3.lieferung, false);
  assert.equal(a3.baum_nr, 0);
  assert.equal(a3.status, "geliefert");

  // a4 hatte die schon vergebene Nummer 2 -> neue Nummer, alte steht in der Notiz
  assert.equal(a4.baum_nr, 3);
  assert.match(a4.notiz, /Nr\. 2 war doppelt/);
  assert.equal(a4._formular, "05.12.2025 10:15:00");
  assert.equal(plan.warnungen.length, 1);
  assert.deepEqual(plan.fahrerNamen, ["Fahrer X", "Fahrer Y"]);
});
