// CSV lesen (RFC 4180): Anführungszeichen, Zeilenumbrüche in Feldern, BOM.
// Trennzeichen wird erkannt: Google Sheets exportiert mit Komma, Excel (deutsch) mit Semikolon.

/** Trennzeichen anhand der Kopfzeile erraten. */
export function trennzeichen(text) {
  const kopf = text.replace(/^﻿/, "").split(/\r?\n/)[0] || "";
  const anzahl = (z) => kopf.split(z).length - 1;
  return anzahl(";") > anzahl(",") ? ";" : anzahl("\t") > anzahl(",") ? "\t" : ",";
}

/** Text -> Liste von Zeilen (Arrays). */
export function zeilenLesen(text, trenn = trennzeichen(text)) {
  const s = text.replace(/^﻿/, "");
  const zeilen = [];
  let zeile = [];
  let feld = "";
  let inAnf = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inAnf) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          feld += '"';
          i++;
        } else inAnf = false;
      } else feld += c;
    } else if (c === '"') inAnf = true;
    else if (c === trenn) {
      zeile.push(feld);
      feld = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      zeile.push(feld);
      zeilen.push(zeile);
      zeile = [];
      feld = "";
    } else feld += c;
  }
  if (feld !== "" || zeile.length) {
    zeile.push(feld);
    zeilen.push(zeile);
  }
  return zeilen;
}

/** Kopfzeile vereinfachen, damit kleine Abweichungen (Groß/Klein, Leerzeichen) egal sind. */
export function schluessel(name) {
  return String(name || "")
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Text -> Liste von Objekten {spaltenname: wert}; leere Zeilen werden übersprungen. */
export function objekteLesen(text) {
  const [kopf, ...rest] = zeilenLesen(text);
  if (!kopf) return [];
  const namen = kopf.map(schluessel);
  return rest
    .filter((z) => z.some((f) => String(f).trim() !== ""))
    .map((z) => Object.fromEntries(namen.map((n, i) => [n, (z[i] ?? "").trim()])));
}
