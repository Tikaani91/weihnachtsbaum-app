// Hilfsfunktionen für die Hooks, die PocketBase-Objekte lesen.
// Wichtig: In PocketBase-Hooks sind Funktionen, die oben in einer *.pb.js-Datei stehen,
// innerhalb der Handler NICHT sichtbar. Darum liegen sie hier und werden per require geladen.

/** Rolle des Aufrufers: Superuser zählen als Admin. */
function rolleVon(e) {
  if (e.hasSuperuserAuth && e.hasSuperuserAuth()) return "admin";
  if (!e.auth) return "";
  if (e.auth.collection().name === "users" && !e.auth.getBool("freigegeben")) return ""; // noch nicht freigegeben
  return e.auth.getString("rolle") || "verkauf";
}

/** Aktive Saison (oder die angegebene). */
function saisonVon(app, saisonId) {
  if (saisonId) return app.findRecordById("saisons", saisonId);
  return app.findFirstRecordByFilter("saisons", "aktiv = true");
}

function saisonWerte(s) {
  return {
    baumnr_max: s.getInt("baumnr_max"),
    preis_min: s.getFloat("preis_min"),
    preis_max: s.getFloat("preis_max"),
  };
}

function verkaufWerte(r) {
  return {
    lieferung: r.getBool("lieferung"),
    baum_nr: r.getInt("baum_nr"),
    name: r.getString("name"),
    adresse: r.getString("adresse"),
    preis: r.getFloat("preis"),
    bezahlart: r.getString("bezahlart"),
  };
}

/** Höchster Wert einer Spalte per SQL, 0 wenn leer. */
function maxWert(app, sql, params) {
  var res = new DynamicModel({ m: 0 });
  app.db().newQuery(sql).bind(params || {}).one(res);
  return res.m || 0;
}

module.exports = {
  rolleVon: rolleVon,
  saisonVon: saisonVon,
  saisonWerte: saisonWerte,
  verkaufWerte: verkaufWerte,
  maxWert: maxWert,
};
