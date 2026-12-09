/// <reference path="../pb_data/types.d.ts" />
// Startdaten: aktive Saison 2026 mit den Werten der bisherigen AppSheet-App.
// Fahrer, Straßen und Stammkunden kommen später per Import bzw. über das Admin-Dashboard.

migrate((app) => {
  const col = app.findCollectionByNameOrId("saisons");
  const s = new Record(col);
  s.set("jahr", 2026);
  s.set("aktiv", true);
  s.set("startbestand", 0);
  s.set("baumnr_max", 270);
  s.set("preis_min", 1);
  s.set("preis_max", 100);
  s.set("plz", "58791");
  s.set("ort", "Werdohl");
  app.save(s);
}, (app) => {
  const s = app.findFirstRecordByFilter("saisons", "jahr = 2026");
  app.delete(s);
});
