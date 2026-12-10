/// <reference path="../pb_data/types.d.ts" />
// Fahrer dürfen ihren Namen selbst in die Fahrerliste eintragen (wie in AppSheet: freie Eingabe).
// Ändern, deaktivieren und löschen bleibt dem Admin vorbehalten.

migrate((app) => {
  const c = app.findCollectionByNameOrId("fahrer");
  c.createRule = "@request.auth.id != ''";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("fahrer");
  c.createRule = "@request.auth.rolle = 'admin'";
  app.save(c);
});
