// Geokodierung (Adresse -> Kartenposition) – reine Hilfsfunktionen, auch in Node testbar.

/** Muss diese Adresse (neu) in Koordinaten umgewandelt werden? */
function brauchtGeokodierung(adresse, geoAdresse) {
  var a = String(adresse || "").trim();
  return a !== "" && a !== String(geoAdresse || "").trim();
}

/** Antwort von Nominatim (format=jsonv2) auswerten. */
function ausNominatim(json) {
  if (!json || !json.length) return null;
  var lat = parseFloat(json[0].lat);
  var lng = parseFloat(json[0].lon);
  if (!isFinite(lat) || !isFinite(lng)) return null;
  return { lat: lat, lng: lng };
}

/** Straßenname aus "Hauptstraße 12a, 58791 Werdohl" -> "Hauptstraße" (für die Ersatzposition). */
function strassenName(adresse) {
  var teil = String(adresse || "").split(",")[0].trim();
  return teil.replace(/\s+\d+\s*[a-zA-Z]?(\s*[-\/]\s*\d+\s*[a-zA-Z]?)?$/, "").trim();
}

/** "Am Hagen 12, 58791 Werdohl" -> "Am Hagen, 58791 Werdohl" (zweiter Versuch auf Straßenebene). */
function ohneHausnummer(adresse) {
  var teile = String(adresse || "").split(",");
  var strasse = strassenName(adresse);
  if (!strasse || strasse === teile[0].trim()) return "";
  return [strasse].concat(teile.slice(1).map(function (t) { return t.trim(); })).join(", ");
}

/** Such-URL für Nominatim. */
function nominatimUrl(basis, adresse) {
  var b = String(basis || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
  return b + "/search?format=jsonv2&limit=1&countrycodes=de&q=" + encodeURIComponent(String(adresse).trim());
}

module.exports = {
  brauchtGeokodierung: brauchtGeokodierung,
  ausNominatim: ausNominatim,
  strassenName: strassenName,
  ohneHausnummer: ohneHausnummer,
  nominatimUrl: nominatimUrl,
};
