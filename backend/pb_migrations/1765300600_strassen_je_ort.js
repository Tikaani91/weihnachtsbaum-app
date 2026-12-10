/// <reference path="../pb_data/types.d.ts" />
// Straßenverzeichnis für mehrere Orte:
// - Eindeutig ist eine Straße jetzt je (Name, PLZ, Ort) – "Hauptstraße" darf es in Werdohl UND Neuenrade geben.
// - Jedes freigegebene Konto darf Straßen ergänzen (z. B. beim Erfassen einer Lieferung in einen anderen Ort
//   werden die Straßen dieses Ortes aus OpenStreetMap nachgeladen). Ändern/Löschen bleibt beim Admin.

migrate((app) => {
  const c = app.findCollectionByNameOrId("strassen");
  c.removeIndex("idx_strassen_name_plz");
  c.addIndex("idx_strassen_name_plz_ort", true, "name, plz, ort", "");
  c.addIndex("idx_strassen_ort", false, "ort", "");
  c.createRule = "@request.auth.id != '' && @request.auth.freigegeben = true";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("strassen");
  c.removeIndex("idx_strassen_name_plz_ort");
  c.removeIndex("idx_strassen_ort");
  c.addIndex("idx_strassen_name_plz", true, "name, plz", "");
  c.createRule = "@request.auth.rolle = 'admin' && @request.auth.freigegeben = true";
  app.save(c);
});
