// Abbildung der Google-Sheet-Spalten (AppSheet-App 2.0) auf die neue Datenbank.
// Spaltennamen siehe docs/03-appsheet-ist-analyse.md. Reine Funktionen – testbar ohne Server.
import { schluessel } from "./csv.mjs";

/** Wert einer Spalte; mehrere mögliche Spaltennamen (erster gefundener gewinnt). */
export function spalte(obj, ...namen) {
  for (const n of namen) {
    const k = schluessel(n);
    if (k in obj && obj[k] !== "") return obj[k];
  }
  return "";
}

export function janein(w) {
  const s = String(w || "").trim().toLowerCase();
  if (["true", "wahr", "ja", "1", "yes", "x"].includes(s)) return true;
  if (["false", "falsch", "nein", "0", "no", ""].includes(s)) return false;
  return null;
}

/** "40", "40,00 €", "€40.00", "1.234,50" -> Zahl (0 wenn leer/ungültig). */
export function zahl(w) {
  let s = String(w || "").replace(/[€\s]/g, "");
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** Abstand Europe/Berlin zu UTC in Minuten für einen Zeitpunkt. */
function berlinVersatz(utcMs) {
  const teile = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const g = Object.fromEntries(teile.map((t) => [t.type, t.value]));
  const alsUtc = Date.UTC(+g.year, +g.month - 1, +g.day, +g.hour, +g.minute, +g.second);
  return (alsUtc - utcMs) / 60000;
}

/**
 * Datum/Zeit aus dem Sheet (deutsche Ortszeit) -> ISO-UTC für PocketBase.
 * Versteht "9.12.2025 14:03:22", "09.12.2025 14:03", "2025-12-09 14:03:22", ISO mit Zone.
 */
export function zeitpunkt(w) {
  const s = String(w || "").trim();
  if (!s) return "";
  if (/\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) return new Date(s).toISOString();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  let t;
  if (m) {
    const jahr = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    t = [jahr, +m[2], +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)];
  } else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/))) {
    t = [+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)];
  } else return "";
  const alsUtc = Date.UTC(t[0], t[1] - 1, t[2], t[3], t[4], t[5]);
  const versatz = berlinVersatz(alsUtc - 60 * 60000); // Näherung, dann korrigieren
  let utc = alsUtc - versatz * 60000;
  utc = alsUtc - berlinVersatz(utc) * 60000;
  return new Date(utc).toISOString();
}

// ---------------------------------------------------------------------------

export function strasse(o, plz, ort) {
  const name = spalte(o, "Straßenname", "Strassenname", "Straße", "Name");
  if (!name) return null;
  return { name, stadtteil: spalte(o, "Stadtteil", "Stadt-Stadtteil"), plz, ort };
}

export function stammkunde(o) {
  const name = spalte(o, "Name");
  if (!name) return null;
  return {
    name,
    adresse: spalte(o, "Straße, Hausnummer, Stadt", "Adresse"),
    email: spalte(o, "E-Mail", "E-Mail Adresse", "Email"),
    notiz: spalte(o, "Notiz"),
  };
}

export function onlineBestellung(o) {
  const zeitstempel = zeitpunkt(spalte(o, "Zeitstempel", "Timestamp"));
  if (!zeitstempel) return null;
  return {
    zeitstempel,
    _roh_zeitstempel: spalte(o, "Zeitstempel", "Timestamp"),
    name: spalte(o, "Dein Name", "Name"),
    adresse: spalte(o, "Lieferadresse (Straße Hausnummer, PLZ Ort)", "Lieferadresse"),
    email: spalte(o, "E-Mail Adresse (für Lieferbestätigung)", "E-Mail"),
  };
}

const STATUS = ["neu", "verladen", "geliefert"];

/**
 * Verkäufe ("Datenaufnahme") planen: umwandeln, prüfen, doppelte Baumnummern auflösen.
 * Liefert { datensaetze, warnungen, fahrerNamen, baumnrMax, preisMax }.
 */
export function verkaeufePlanen(zeilen) {
  const warnungen = [];
  const datensaetze = [];
  const vergeben = new Set();
  const fahrerNamen = new Set();

  zeilen.forEach((o, i) => {
    const zeile = i + 2; // +1 Kopfzeile, +1 weil Tabellen bei 1 beginnen
    const lieferungRoh = spalte(o, "Lieferung");
    const preis = zahl(spalte(o, "Preis"));
    const lieferung = janein(lieferungRoh) === true;
    const name = spalte(o, "Name");
    if (!lieferungRoh && !preis && !name) return; // leere Zeile aus dem Sheet

    const v = {
      _zeile: zeile,
      _quelle: spalte(o, "Unique ID"),
      lieferung,
      baum_nr: lieferung ? Math.round(zahl(spalte(o, "Baum Nummer"))) : 0,
      name,
      adresse: lieferung ? spalte(o, "Straße, Hausnummer, Stadt") : "",
      notiz: spalte(o, "Notiz"),
      email: spalte(o, "E-Mailadresse (Kunde)", "E-Mail"),
      preis,
      bezahlart: /karte/i.test(spalte(o, "Bezahlart")) ? "karte" : "bar",
      geld_erhalten: zahl(spalte(o, "Geld erhalten")),
      bezahlt: /bezahlt/i.test(spalte(o, "Bezahlstatus")) || /karte/i.test(spalte(o, "Bezahlart")),
      status: STATUS.includes(spalte(o, "Status (neu, verladen, geliefert)", "Status").toLowerCase())
        ? spalte(o, "Status (neu, verladen, geliefert)", "Status").toLowerCase()
        : lieferung ? "neu" : "geliefert",
      _fahrer: spalte(o, "Fahrer").split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean),
      tour_pos: Math.round(zahl(spalte(o, "Tourreihenfolge"))),
      zeit_neu: zeitpunkt(spalte(o, "Zeitpunkt neu")),
      zeit_verladen: zeitpunkt(spalte(o, "Zeitpunkt verladen")),
      zeit_geliefert: zeitpunkt(spalte(o, "Zeitpunkt geliefert")),
      _formular: spalte(o, "Formular Import"),
    };
    if (!lieferung) v.status = "geliefert";
    v._fahrer.forEach((f) => fahrerNamen.add(f));

    if (lieferung) {
      if (!v.name) {
        v.name = "(ohne Name)";
        warnungen.push(`Zeile ${zeile}: Lieferung ohne Name – als „(ohne Name)“ übernommen.`);
      }
      if (!v.adresse) {
        v.adresse = "(ohne Adresse)";
        warnungen.push(`Zeile ${zeile}: Lieferung ohne Adresse – als „(ohne Adresse)“ übernommen.`);
      }
      if (!v.baum_nr) warnungen.push(`Zeile ${zeile}: Lieferung ohne Baumnummer – bekommt eine neue.`);
      else if (vergeben.has(v.baum_nr)) {
        warnungen.push(`Zeile ${zeile}: Baumnummer ${v.baum_nr} doppelt – bekommt eine neue, alte Nummer steht in der Notiz.`);
        v.notiz = [v.notiz, `[Import: Nr. ${v.baum_nr} war doppelt]`].filter(Boolean).join(" ");
        v.baum_nr = 0;
      }
      if (v.baum_nr) vergeben.add(v.baum_nr);
    }
    datensaetze.push(v);
  });

  // Fehlende/doppelte Nummern hinten anhängen
  let naechste = Math.max(0, ...vergeben);
  for (const v of datensaetze) if (v.lieferung && !v.baum_nr) v.baum_nr = ++naechste;

  return {
    datensaetze,
    warnungen,
    fahrerNamen: [...fahrerNamen].sort(),
    baumnrMax: Math.max(270, naechste),
    preisMax: Math.max(100, ...datensaetze.map((v) => v.preis)),
  };
}

/** Feld für den Server: Hilfsfelder (_...) entfernen. */
export function ohneHilfsfelder(v) {
  return Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith("_")));
}
