// Fachregeln der Weihnachtsbaum-App als reine Funktionen.
// Werden von den PocketBase-Hooks (pb_hooks/main.pb.js) und von den Node-Tests (backend/test) genutzt.
// Kein Zugriff auf PocketBase-Objekte hier: nur einfache Werte rein, Ergebnis raus.

var STATUS = ["neu", "verladen", "geliefert"];
var ROLLEN = ["verkauf", "fahrer", "admin"];

/** Anfangsstatus eines neuen Verkaufs: Mitnahme ist sofort "geliefert". */
function anfangsStatus(lieferung) {
  return lieferung ? "neu" : "geliefert";
}

/**
 * Prüft einen neuen oder geänderten Verkauf gegen die Saison-Einstellungen.
 * v: { lieferung, baum_nr, name, adresse, preis, bezahlart }
 * saison: { baumnr_max, preis_min, preis_max }
 * Liefert eine Liste von Fehlermeldungen (leer = in Ordnung).
 */
function pruefeVerkauf(v, saison) {
  var fehler = [];
  var max = saison.baumnr_max || 270;
  if (v.lieferung) {
    if (!v.baum_nr || v.baum_nr < 1 || v.baum_nr > max) {
      fehler.push("Baumnummer muss bei Lieferung zwischen 1 und " + max + " liegen.");
    }
    if (!v.name || !String(v.name).trim()) fehler.push("Name ist bei Lieferung Pflicht.");
    if (!v.adresse || !String(v.adresse).trim()) fehler.push("Adresse ist bei Lieferung Pflicht.");
  } else if (v.baum_nr && (v.baum_nr < 0 || v.baum_nr > max)) {
    fehler.push("Baumnummer liegt außerhalb von 1 bis " + max + ".");
  }
  if (v.preis) {
    var pmin = saison.preis_min || 0;
    var pmax = saison.preis_max || 0;
    if (v.preis < pmin || (pmax > 0 && v.preis > pmax)) {
      fehler.push("Preis muss zwischen " + pmin + " und " + pmax + " € liegen.");
    }
  }
  if (v.bezahlart && v.bezahlart !== "bar" && v.bezahlart !== "karte") {
    fehler.push("Unbekannte Bezahlart.");
  }
  return fehler;
}

/**
 * Erlaubte Statuswechsel (wie in der AppSheet-App):
 *   neu -> verladen          nur Fahrer/Admin ("verladen")
 *   verladen -> geliefert    nur Fahrer/Admin ("Zugestellt")
 *   verladen -> neu          alle ("Status zurück auf neu")
 *   alles andere             nur Admin
 * Liefert null (erlaubt) oder eine Fehlermeldung.
 */
function pruefeStatuswechsel(alt, neu, rolle) {
  if (STATUS.indexOf(neu) < 0) return "Unbekannter Status: " + neu;
  if (alt === neu) return null;
  if (rolle === "admin") return null;
  var fahrerOderAdmin = rolle === "fahrer";
  if (alt === "neu" && neu === "verladen") return fahrerOderAdmin ? null : "Nur Fahrer dürfen Bäume verladen.";
  if (alt === "verladen" && neu === "geliefert") return fahrerOderAdmin ? null : "Nur Fahrer dürfen Bäume als zugestellt melden.";
  if (alt === "verladen" && neu === "neu") return null;
  return "Statuswechsel " + alt + " → " + neu + " ist nur für Admins erlaubt.";
}

/**
 * Darf die Fahrer-Zuordnung geändert werden?
 * Admin immer. Fahrer ja – aber einen Baum, der schon auf einem anderen Fahrzeug liegt,
 * nicht "wegverladen" (zwei Fahrer verladen denselben Baum offline: der Erste gewinnt).
 * Alle anderen nur beim Zurücksetzen auf "neu" mit leerer Liste.
 */
function pruefeFahrerAenderung(altListe, neuListe, neuStatus, rolle, altStatus) {
  if (gleicheListe(altListe, neuListe)) return null;
  if (rolle === "admin") return null;
  if (rolle === "fahrer") {
    if (altStatus === "verladen" && neuStatus === "verladen" && (altListe || []).length > 0) {
      return "Dieser Baum wurde bereits von einem anderen Fahrer verladen.";
    }
    return null;
  }
  if (neuStatus === "neu" && neuListe.length === 0) return null;
  return "Nur Fahrer dürfen die Fahrer-Zuordnung ändern.";
}

/**
 * Darf ein Benutzer sein eigenes Profil so ändern?
 * Wie in AppSheet darf man selbst zwischen Verkauf und Fahrer wechseln,
 * aber nicht zum Admin werden, Admin-Rechte abgeben oder die Kassengerät-Sperre ändern.
 */
function pruefeProfilAenderung(alt, neu, istAdmin) {
  if (istAdmin) return null;
  if (!!alt.freigegeben !== !!neu.freigegeben) return "Freigeben kann nur ein Admin.";
  if (alt.kassengeraet !== neu.kassengeraet) return "Die Kassengerät-Einstellung kann nur ein Admin ändern.";
  if (alt.rolle !== neu.rolle) {
    if (alt.kassengeraet) return "Auf einem Kassengerät ist die Rolle fest eingestellt.";
    if (neu.rolle === "admin" || alt.rolle === "admin") return "Admin-Rechte vergibt nur ein Admin.";
    if (ROLLEN.indexOf(neu.rolle) < 0) return "Unbekannte Rolle.";
  }
  if (alt.fahrer !== neu.fahrer && alt.kassengeraet) return "Auf einem Kassengerät ist kein Fahrer einstellbar.";
  return null;
}

/** Felder, die bei einem Statuswechsel automatisch gesetzt bzw. geleert werden. */
function folgeAenderungen(altStatus, neuStatus, aktuell, jetzt) {
  var a = {};
  if (altStatus === neuStatus) return a;
  if (neuStatus === "verladen") {
    if (!aktuell.zeit_verladen) a.zeit_verladen = jetzt;
  } else if (neuStatus === "geliefert") {
    if (!aktuell.zeit_geliefert) a.zeit_geliefert = jetzt;
    a.tour_pos = 0;
  } else if (neuStatus === "neu") {
    a.fahrer = [];
    a.zeit_verladen = "";
    a.zeit_geliefert = "";
    a.tour_pos = 0;
  }
  return a;
}

/** Wechselgeld bei Barzahlung. */
function wechselgeld(geldErhalten, preis) {
  return Math.round((Number(geldErhalten || 0) - Number(preis || 0)) * 100) / 100;
}

/** Vorschlag "Geld erhalten": Preis auf volle 10 € aufgerundet (wie in AppSheet). */
function vorschlagGeldErhalten(preis) {
  if (!preis) return 0;
  return Math.ceil(Number(preis) / 10) * 10;
}

function gleicheListe(a, b) {
  a = a || [];
  b = b || [];
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

module.exports = {
  STATUS: STATUS,
  ROLLEN: ROLLEN,
  anfangsStatus: anfangsStatus,
  pruefeVerkauf: pruefeVerkauf,
  pruefeStatuswechsel: pruefeStatuswechsel,
  pruefeFahrerAenderung: pruefeFahrerAenderung,
  pruefeProfilAenderung: pruefeProfilAenderung,
  folgeAenderungen: folgeAenderungen,
  wechselgeld: wechselgeld,
  vorschlagGeldErhalten: vorschlagGeldErhalten,
};
