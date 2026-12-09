/// <reference path="../pb_data/types.d.ts" />
// Datenbank-Schema der Weihnachtsbaum-App (siehe docs/02-architektur-und-bauplan.md, Kapitel 3).
// Regeln: null = nur Superuser, "" = jeder. Alle fachlichen Collections verlangen einen Login.
// Hinweis: Alles steht bewusst INNERHALB von migrate(), weil PocketBase Code außerhalb
// der Callbacks nicht zuverlässig in den Callback-Kontext übernimmt.

migrate((app) => {
  const ANGEMELDET = "@request.auth.id != ''";
  const ADMIN = "@request.auth.rolle = 'admin'";
  const zeit = () => [
    { type: "autodate", name: "created", onCreate: true, onUpdate: false },
    { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
  ];
  const text = (name, max, extra) => Object.assign({ type: "text", name: name, max: max }, extra || {});
  const zahl = (name, extra) => Object.assign({ type: "number", name: name }, extra || {});
  const ganz = (name, extra) => Object.assign({ type: "number", name: name, onlyInt: true }, extra || {});

  // ---------- Saisons ----------
  const saisons = new Collection({
    type: "base",
    name: "saisons",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ADMIN,
    updateRule: ADMIN,
    deleteRule: null,
    fields: [
      ganz("jahr", { required: true, min: 2000, max: 2100, presentable: true }),
      { type: "bool", name: "aktiv" },
      ganz("startbestand", { min: 0 }),
      ganz("baumnr_max", { min: 1 }),
      zahl("preis_min", { min: 0 }),
      zahl("preis_max", { min: 0 }),
      text("plz", 10),
      text("ort", 100),
    ].concat(zeit()),
    indexes: ["CREATE UNIQUE INDEX idx_saisons_jahr ON saisons (jahr)"],
  });
  app.save(saisons);

  // ---------- Fahrer ----------
  const fahrer = new Collection({
    type: "base",
    name: "fahrer",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ADMIN,
    updateRule: ADMIN,
    deleteRule: ADMIN,
    fields: [text("name", 50, { required: true, presentable: true }), { type: "bool", name: "aktiv" }].concat(zeit()),
    indexes: ["CREATE UNIQUE INDEX idx_fahrer_name ON fahrer (name)"],
  });
  app.save(fahrer);

  // ---------- Straßenverzeichnis ----------
  const strassen = new Collection({
    type: "base",
    name: "strassen",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ADMIN,
    updateRule: ADMIN,
    deleteRule: ADMIN,
    fields: [
      text("name", 150, { required: true, presentable: true }),
      text("stadtteil", 100),
      text("plz", 10),
      text("ort", 100),
      zahl("lat"),
      zahl("lng"),
    ].concat(zeit()),
    indexes: ["CREATE UNIQUE INDEX idx_strassen_name_plz ON strassen (name, plz)"],
  });
  app.save(strassen);

  // ---------- Stammkunden ----------
  const stammkunden = new Collection({
    type: "base",
    name: "stammkunden",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ANGEMELDET,
    updateRule: ANGEMELDET,
    deleteRule: ADMIN,
    fields: [
      text("name", 150, { required: true, presentable: true }),
      text("adresse", 300),
      zahl("lat"),
      zahl("lng"),
      { type: "email", name: "email" },
      text("notiz", 300),
    ].concat(zeit()),
    indexes: ["CREATE INDEX idx_stammkunden_name ON stammkunden (name)"],
  });
  app.save(stammkunden);

  // ---------- Online-Bestellungen (heute: Google-Formular) ----------
  const online = new Collection({
    type: "base",
    name: "online_bestellungen",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ADMIN,
    updateRule: ADMIN,
    deleteRule: ADMIN,
    fields: [
      { type: "date", name: "zeitstempel", required: true },
      text("name", 150, { presentable: true }),
      text("adresse", 300),
      { type: "email", name: "email" },
    ].concat(zeit()),
  });
  app.save(online);

  // ---------- Verkäufe (heute: "Datenaufnahme") ----------
  const verkaeufe = new Collection({
    type: "base",
    name: "verkaeufe",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: ANGEMELDET,
    updateRule: ANGEMELDET,
    deleteRule: ADMIN,
    fields: [
      { type: "relation", name: "saison", collectionId: saisons.id, maxSelect: 1 },
      ganz("lfd_nr", { min: 0 }),
      ganz("baum_nr", { min: 0, presentable: true }),
      { type: "bool", name: "lieferung" },
      text("name", 150, { presentable: true }),
      text("adresse", 300),
      zahl("lat"),
      zahl("lng"),
      text("notiz", 300),
      { type: "email", name: "email" },
      zahl("preis", { min: 0 }),
      { type: "select", name: "bezahlart", values: ["bar", "karte"], maxSelect: 1 },
      zahl("geld_erhalten", { min: 0 }),
      { type: "bool", name: "bezahlt" },
      { type: "select", name: "status", values: ["neu", "verladen", "geliefert"], maxSelect: 1 },
      { type: "relation", name: "fahrer", collectionId: fahrer.id, maxSelect: 5 },
      ganz("tour_pos", { min: 0 }),
      { type: "date", name: "zeit_neu" },
      { type: "date", name: "zeit_verladen" },
      { type: "date", name: "zeit_geliefert" },
      { type: "relation", name: "online_bestellung", collectionId: online.id, maxSelect: 1 },
      { type: "relation", name: "stammkunde", collectionId: stammkunden.id, maxSelect: 1 },
      text("geraet", 50),
    ].concat(zeit()),
    indexes: [
      // Baumnummer eindeutig je Saison (0 = keine Nummer, z. B. Mitnahme)
      "CREATE UNIQUE INDEX idx_verkaeufe_baumnr ON verkaeufe (saison, baum_nr) WHERE baum_nr > 0",
      // jede Online-Bestellung höchstens einmal übernehmen
      "CREATE UNIQUE INDEX idx_verkaeufe_online ON verkaeufe (online_bestellung) WHERE online_bestellung != ''",
      "CREATE INDEX idx_verkaeufe_status ON verkaeufe (saison, status)",
      "CREATE INDEX idx_verkaeufe_updated ON verkaeufe (updated)",
    ],
  });
  app.save(verkaeufe);

  // ---------- Reservierte Baumnummern (für Offline-Erfassung) ----------
  const baumnummern = new Collection({
    type: "base",
    name: "baumnummern",
    listRule: ANGEMELDET,
    viewRule: ANGEMELDET,
    createRule: null, // nur über /api/wb/baumnummern
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "relation", name: "saison", collectionId: saisons.id, maxSelect: 1, required: true },
      ganz("nummer", { min: 1, required: true }),
      text("geraet", 50),
      text("benutzer", 15),
    ].concat(zeit()),
    indexes: ["CREATE UNIQUE INDEX idx_baumnummern ON baumnummern (saison, nummer)"],
  });
  app.save(baumnummern);

  // ---------- Benutzer: Rolle, Fahrer, Kassengerät ----------
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new SelectField({ name: "rolle", values: ["verkauf", "fahrer", "admin"], maxSelect: 1 }));
  users.fields.add(new RelationField({ name: "fahrer", collectionId: fahrer.id, maxSelect: 1 }));
  users.fields.add(new BoolField({ name: "kassengeraet" }));
  users.listRule = "id = @request.auth.id || " + ADMIN;
  users.viewRule = "id = @request.auth.id || " + ADMIN;
  users.createRule = ADMIN;
  users.updateRule = "id = @request.auth.id || " + ADMIN;
  users.deleteRule = ADMIN;
  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  for (const f of ["rolle", "fahrer", "kassengeraet"]) users.fields.removeByName(f);
  app.save(users);
  for (const n of ["baumnummern", "verkaeufe", "online_bestellungen", "stammkunden", "strassen", "fahrer", "saisons"]) {
    app.delete(app.findCollectionByNameOrId(n));
  }
});
