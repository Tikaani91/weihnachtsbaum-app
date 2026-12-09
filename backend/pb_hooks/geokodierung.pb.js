/// <reference path="../pb_data/types.d.ts" />
// Wandelt Lieferadressen einmal pro Minute in Kartenpositionen um.
//
// Dienst: Nominatim (OpenStreetMap). Es wird NUR die Adresse übertragen, kein Name.
// Nutzungsregeln: höchstens 1 Anfrage pro Sekunde, eindeutige Kennung (User-Agent).
// Einstellungen über Umgebungsvariablen des Containers:
//   WB_GEOKODIERUNG=aus      -> abschalten (dann nur Ersatzposition aus dem Straßenverzeichnis)
//   WB_NOMINATIM_URL=...     -> eigener/anderer Nominatim-Server
//   WB_GEO_KONTAKT=...       -> Kontakt (E-Mail/URL) für den User-Agent, empfohlen von Nominatim

cronAdd("wb_geokodierung", "* * * * *", () => {
  const G = require(`${__hooks}/lib/geo.js`);
  const aus = ($os.getenv("WB_GEOKODIERUNG") || "").toLowerCase() === "aus";
  const basis = $os.getenv("WB_NOMINATIM_URL") || "https://nominatim.openstreetmap.org";
  const kontakt = $os.getenv("WB_GEO_KONTAKT") || "selbst gehostet";
  const MAX_JE_LAUF = 25;
  let anfragen = 0;

  function nominatim(adresse) {
    if (aus) return null;
    if (anfragen > 0) sleep(1100); // höchstens 1 Anfrage pro Sekunde
    anfragen++;
    try {
      const res = $http.send({
        url: G.nominatimUrl(basis, adresse),
        method: "GET",
        headers: { "User-Agent": "Weihnachtsbaum-App/1.0 (" + kontakt + ")", "Accept-Language": "de" },
        timeout: 10,
      });
      if (res.statusCode !== 200) return null;
      return G.ausNominatim(res.json);
    } catch (err) {
      console.log("Geokodierung fehlgeschlagen:", err);
      return null;
    }
  }

  function ersatzAusStrassen(adresse) {
    const name = G.strassenName(adresse);
    if (!name) return null;
    try {
      const s = $app.findFirstRecordByFilter("strassen", "name = {:n} && lat != 0", { n: name });
      return { lat: s.getFloat("lat"), lng: s.getFloat("lng") };
    } catch (_) {
      return null;
    }
  }

  for (const c of ["verkaeufe", "stammkunden"]) {
    if (anfragen >= MAX_JE_LAUF) break;
    let liste = [];
    try {
      liste = $app.findRecordsByFilter(c, "adresse != '' && adresse != geo_adresse", "-updated", MAX_JE_LAUF, 0);
    } catch (_) {
      continue;
    }
    for (const r of liste) {
      if (anfragen >= MAX_JE_LAUF) break;
      const adresse = r.getString("adresse");
      if (!G.brauchtGeokodierung(adresse, r.getString("geo_adresse"))) continue;
      const strasse = G.ohneHausnummer(adresse);
      const pos = nominatim(adresse) || (strasse ? nominatim(strasse) : null) || ersatzAusStrassen(adresse);
      r.set("lat", pos ? pos.lat : 0);
      r.set("lng", pos ? pos.lng : 0);
      r.set("geo_adresse", adresse); // auch ohne Treffer merken, sonst wird es jede Minute neu versucht
      try {
        $app.save(r);
      } catch (err) {
        console.log("Speichern der Position fehlgeschlagen:", r.id, err);
      }
    }
  }
});
