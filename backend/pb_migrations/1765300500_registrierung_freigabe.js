/// <reference path="../pb_data/types.d.ts" />
// Selbstregistrierung mit Freigabe:
// - Jeder darf sich registrieren (users.createRule = ""), bekommt aber nichts zu sehen,
//   bis ein Admin ihn freigibt (users.freigegeben = true).
// - Alle fachlichen Regeln verlangen ab jetzt "angemeldet UND freigegeben".
// Was bei der Registrierung gesetzt werden darf, regelt der Hook in pb_hooks/main.pb.js.

migrate((app) => {
  const FREI = "@request.auth.id != '' && @request.auth.freigegeben = true";
  const ADMIN = "@request.auth.rolle = 'admin' && @request.auth.freigegeben = true";
  const ersetzen = (regel) => {
    if (regel === null || regel === undefined) return regel;
    return regel
      .split("@request.auth.id != ''").join("__FREI__")
      .split("@request.auth.rolle = 'admin'").join("__ADMIN__")
      .split("__FREI__").join(FREI)
      .split("__ADMIN__").join(ADMIN);
  };

  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new BoolField({ name: "freigegeben" }));
  users.createRule = ""; // Registrierung für alle
  users.listRule = "id = @request.auth.id || (" + ADMIN + ")";
  users.viewRule = "id = @request.auth.id || (" + ADMIN + ")";
  users.updateRule = "id = @request.auth.id || (" + ADMIN + ")";
  users.deleteRule = ADMIN;
  // Admins verwalten Konten vollständig (E-Mail sehen, Passwort neu setzen)
  users.manageRule = ADMIN;
  app.save(users);

  // Wer schon ein Konto hat (vom Admin angelegt), bleibt freigegeben
  app.db().newQuery("UPDATE users SET freigegeben = TRUE").execute();

  for (const name of ["saisons", "fahrer", "strassen", "stammkunden", "online_bestellungen", "verkaeufe", "baumnummern"]) {
    const c = app.findCollectionByNameOrId(name);
    for (const r of ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]) c[r] = ersetzen(c[r]);
    app.save(c);
  }
}, (app) => {
  const zurueck = (regel) =>
    regel === null || regel === undefined
      ? regel
      : regel
          .split("@request.auth.id != '' && @request.auth.freigegeben = true").join("@request.auth.id != ''")
          .split("@request.auth.rolle = 'admin' && @request.auth.freigegeben = true").join("@request.auth.rolle = 'admin'");
  for (const name of ["saisons", "fahrer", "strassen", "stammkunden", "online_bestellungen", "verkaeufe", "baumnummern"]) {
    const c = app.findCollectionByNameOrId(name);
    for (const r of ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"]) c[r] = zurueck(c[r]);
    app.save(c);
  }
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("freigegeben");
  users.createRule = "@request.auth.rolle = 'admin'";
  users.listRule = "id = @request.auth.id || @request.auth.rolle = 'admin'";
  users.viewRule = "id = @request.auth.id || @request.auth.rolle = 'admin'";
  users.updateRule = "id = @request.auth.id || @request.auth.rolle = 'admin'";
  users.deleteRule = "@request.auth.rolle = 'admin'";
  users.manageRule = null;
  app.save(users);
});
