import { expect, test } from "vitest";
import { istUeberlastet, overpassAbfrage, plzAusOverpass, strassenAusOverpass } from "./osm";

test("Überlastung trotz Status 200 wird erkannt", () => {
  expect(istUeberlastet({ remark: "runtime error: Query timed out in \"query\" at line 1" })).toBe(true);
  expect(istUeberlastet({ error: "banned" })).toBe(true);
  expect(istUeberlastet({})).toBe(true);
  expect(istUeberlastet({ elements: [] })).toBe(false);
});

test("Abfrage enthält den Ort, ohne Anführungszeichen einschleusen zu können", () => {
  const q = overpassAbfrage('Werdohl"]');
  expect(q).toContain('area["name"="Werdohl]"]');
  expect(q).toContain("out center tags;");
});

test("Gleichnamige Abschnitte werden zu einer Straße zusammengefasst", () => {
  const s = strassenAusOverpass({
    elements: [
      { type: "way", tags: { name: "Hauptstraße", highway: "primary" }, center: { lat: 51.2, lon: 7.7 } },
      { type: "way", tags: { name: "Hauptstraße", highway: "primary" }, center: { lat: 51.4, lon: 7.9 } },
      { type: "way", tags: { name: "Am Bahnhof", highway: "residential" }, center: { lat: 51.25, lon: 7.75 } },
      { type: "way", tags: {}, center: { lat: 1, lon: 1 } },
    ],
  });
  expect(s).toEqual([
    { name: "Am Bahnhof", lat: 51.25, lng: 7.75 },
    { name: "Hauptstraße", lat: 51.3, lng: 7.8 },
  ]);
});

test("Postleitzahlen aus Hausadressen: häufigste zuerst, Ausreißer weg", () => {
  const adr = (p: string) => ({ type: "node", tags: { "addr:postcode": p } });
  const el = [...Array(18).fill(adr("58809")), adr("58791"), { type: "way", tags: { name: "X", highway: "residential" } }];
  expect(plzAusOverpass({ elements: el })).toEqual(["58809"]);
  const zwei = [...Array(6).fill(adr("58791")), ...Array(4).fill(adr("58809"))];
  expect(plzAusOverpass({ elements: zwei })).toEqual(["58791", "58809"]);
});
