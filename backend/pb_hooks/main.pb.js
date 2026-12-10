/// <reference path="../pb_data/types.d.ts" />
// Server-Regeln der Weihnachtsbaum-App.
// Fachlogik: pb_hooks/lib/regeln.js · Zugriff auf PocketBase: pb_hooks/lib/kontext.js

// ---------------------------------------------------------------------------
// Verkauf anlegen
// ---------------------------------------------------------------------------
onRecordCreateRequest((e) => {
  const R = require(`${__hooks}/lib/regeln.js`);
  const K = require(`${__hooks}/lib/kontext.js`);
  const rec = e.record;

  const saison = K.saisonVon(e.app, rec.getString("saison"));
  rec.set("saison", saison.id);

  if (!rec.getString("zeit_neu")) rec.set("zeit_neu", new DateTime());
  if (!rec.getString("bezahlart")) rec.set("bezahlart", "bar");

  // Status bei Neuanlage immer aus "Lieferung" ableiten (Admins/Import dürfen abweichen)
  if (K.rolleVon(e) !== "admin" || !rec.getString("status")) {
    rec.set("status", R.anfangsStatus(rec.getBool("lieferung")));
  }

  const fehler = R.pruefeVerkauf(K.verkaufWerte(rec), K.saisonWerte(saison));
  if (fehler.length) throw new BadRequestError(fehler.join(" "));

  e.next();
}, "verkaeufe");

// Laufende Nummer je Saison – auch bei Import über das Dashboard
onRecordCreate((e) => {
  const K = require(`${__hooks}/lib/kontext.js`);
  if (!e.record.getInt("lfd_nr")) {
    const m = K.maxWert(e.app, "SELECT COALESCE(MAX(lfd_nr), 0) AS m FROM verkaeufe WHERE saison = {:s}", {
      s: e.record.getString("saison"),
    });
    e.record.set("lfd_nr", m + 1);
  }
  e.next();
}, "verkaeufe");

// ---------------------------------------------------------------------------
// Verkauf ändern: Statuswechsel prüfen und Folgefelder setzen
// ---------------------------------------------------------------------------
onRecordUpdateRequest((e) => {
  const R = require(`${__hooks}/lib/regeln.js`);
  const K = require(`${__hooks}/lib/kontext.js`);
  const rec = e.record;
  const alt = rec.original();
  const rolle = K.rolleVon(e);

  const sAlt = alt.getString("status");
  const sNeu = rec.getString("status");

  const statusFehler = R.pruefeStatuswechsel(sAlt, sNeu, rolle);
  if (statusFehler) throw new ForbiddenError(statusFehler);

  const fahrerFehler = R.pruefeFahrerAenderung(
    alt.getStringSlice("fahrer"),
    rec.getStringSlice("fahrer"),
    sNeu,
    rolle,
    sAlt
  );
  if (fahrerFehler) throw new ForbiddenError(fahrerFehler);

  // Folgefelder (Zeitpunkte, Tourreihenfolge, Fahrer leeren)
  const folge = R.folgeAenderungen(
    sAlt,
    sNeu,
    { zeit_verladen: rec.getString("zeit_verladen"), zeit_geliefert: rec.getString("zeit_geliefert") },
    new DateTime()
  );
  for (const feld in folge) rec.set(feld, folge[feld]);

  if (sAlt !== sNeu && sNeu === "verladen") {
    // Fahrer = eigener Fahrer, falls die App keinen mitgeschickt hat
    let fahrer = rec.getStringSlice("fahrer");
    if (fahrer.length === 0 && e.auth && e.auth.getString("fahrer")) {
      fahrer = [e.auth.getString("fahrer")];
      rec.set("fahrer", fahrer);
    }
    // Tourreihenfolge = höchste eigene + 1 (wie Action "Tourennummer vergeben")
    if (!rec.getInt("tour_pos") && fahrer.length > 0) {
      const m = K.maxWert(
        e.app,
        "SELECT COALESCE(MAX(tour_pos), 0) AS m FROM verkaeufe v " +
          "WHERE v.status = 'verladen' AND v.id != {:id} " +
          "AND EXISTS (SELECT 1 FROM json_each(v.fahrer) WHERE json_each.value = {:f})",
        { id: rec.id, f: fahrer[0] }
      );
      rec.set("tour_pos", m + 1);
    }
  }

  const fehler = R.pruefeVerkauf(K.verkaufWerte(rec), K.saisonWerte(K.saisonVon(e.app, rec.getString("saison"))));
  if (fehler.length) throw new BadRequestError(fehler.join(" "));

  e.next();
}, "verkaeufe");

// ---------------------------------------------------------------------------
// Benutzer: Rolle/Kassengerät schützen, Standardrolle setzen
// ---------------------------------------------------------------------------
onRecordCreate((e) => {
  if (!e.record.getString("rolle")) e.record.set("rolle", "verkauf");
  e.next();
}, "users");

// Registrierung: Wer sich selbst anmeldet, ist "Verkauf" und wartet auf Freigabe.
// Legt ein Admin (oder der Superuser im Dashboard) das Konto an, ist es sofort freigegeben.
onRecordCreateRequest((e) => {
  const K = require(`${__hooks}/lib/kontext.js`);
  if (K.rolleVon(e) === "admin") {
    e.record.set("freigegeben", true);
  } else {
    e.record.set("rolle", "verkauf");
    e.record.set("kassengeraet", false);
    e.record.set("fahrer", "");
    e.record.set("freigegeben", false);
  }
  e.next();
}, "users");

onRecordUpdateRequest((e) => {
  const R = require(`${__hooks}/lib/regeln.js`);
  const K = require(`${__hooks}/lib/kontext.js`);
  const alt = e.record.original();
  const werte = (r) => ({
    rolle: r.getString("rolle"),
    fahrer: r.getString("fahrer"),
    kassengeraet: r.getBool("kassengeraet"),
    freigegeben: r.getBool("freigegeben"),
  });
  const fehler = R.pruefeProfilAenderung(werte(alt), werte(e.record), K.rolleVon(e) === "admin");
  if (fehler) throw new ForbiddenError(fehler);
  e.next();
}, "users");

// ---------------------------------------------------------------------------
// Fahrer: Name säubern, keine Doppelten (Groß/Klein egal), neu = aktiv
// ---------------------------------------------------------------------------
onRecordCreateRequest((e) => {
  const name = e.record.getString("name").trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new BadRequestError("Bitte einen Namen mit mindestens 2 Zeichen eingeben.");
  e.record.set("name", name);
  e.record.set("aktiv", true);
  // "~" heißt "enthält" (ohne Groß/Klein) – darum danach genau vergleichen
  const aehnliche = e.app.findRecordsByFilter("fahrer", "name ~ {:n}", "", 50, 0, { n: name });
  for (let i = 0; i < aehnliche.length; i++) {
    const vorhanden = aehnliche[i].getString("name");
    if (vorhanden.toLowerCase() === name.toLowerCase()) throw new BadRequestError("Diesen Fahrer gibt es schon: " + vorhanden);
  }
  e.next();
}, "fahrer");

// ---------------------------------------------------------------------------
// Straßen: Name/Ort säubern
// ---------------------------------------------------------------------------
onRecordCreateRequest((e) => {
  const name = e.record.getString("name").trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new BadRequestError("Straßenname fehlt.");
  e.record.set("name", name);
  e.record.set("ort", e.record.getString("ort").trim().replace(/\s+/g, " "));
  e.record.set("plz", e.record.getString("plz").trim());
  e.next();
}, "strassen");

// ---------------------------------------------------------------------------
// Baumnummern reservieren (für Erfassung ohne Netz)
// POST /api/wb/baumnummern  { "anzahl": 5, "geraet": "Kasse 1" }
// -> { "saison": "<id>", "nummern": [12, 13, 14, 15, 16] }
// ---------------------------------------------------------------------------
routerAdd(
  "POST",
  "/api/wb/baumnummern",
  (e) => {
    const K = require(`${__hooks}/lib/kontext.js`);
    const body = e.requestInfo().body || {};
    const anzahl = Math.min(Math.max(parseInt(body.anzahl || 1, 10) || 1, 1), 20);
    const geraet = String(body.geraet || "").slice(0, 50);
    const benutzer = e.auth ? e.auth.id : "";
    if (!e.hasSuperuserAuth() && !(e.auth && e.auth.getBool("freigegeben"))) {
      throw new ForbiddenError("Konto noch nicht freigegeben.");
    }

    let saisonId = "";
    const nummern = [];
    e.app.runInTransaction((tx) => {
      const saison = K.saisonVon(tx, "");
      saisonId = saison.id;
      const max = saison.getInt("baumnr_max") || 270;
      const hoechste = K.maxWert(
        tx,
        "SELECT MAX(m) AS m FROM (" +
          "SELECT COALESCE(MAX(baum_nr), 0) AS m FROM verkaeufe WHERE saison = {:s} " +
          "UNION ALL SELECT COALESCE(MAX(nummer), 0) FROM baumnummern WHERE saison = {:s})",
        { s: saison.id }
      );
      const col = tx.findCollectionByNameOrId("baumnummern");
      for (let n = hoechste + 1; n <= max && nummern.length < anzahl; n++) {
        const r = new Record(col);
        r.set("saison", saison.id);
        r.set("nummer", n);
        r.set("geraet", geraet);
        r.set("benutzer", benutzer);
        tx.save(r);
        nummern.push(n);
      }
    });

    if (nummern.length === 0) throw new BadRequestError("Keine freien Baumnummern mehr in dieser Saison.");
    return e.json(200, { saison: saisonId, nummern: nummern });
  },
  $apis.requireAuth("users")
);

// Einfacher Gesundheitscheck für Docker/Unraid
routerAdd("GET", "/api/wb/status", (e) => e.json(200, { ok: true, app: "weihnachtsbaum" }));
