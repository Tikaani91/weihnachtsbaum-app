#!/usr/bin/env node
// Übernahme der Daten aus dem Google Sheet (CSV-Exporte der einzelnen Blätter) in die neue App.
//
// Beispiel (erst Probelauf, dann echt):
//   PB_SU_EMAIL=... PB_SU_PASS=... node tools/import/import.mjs --url https://baum.example.de \
//     --strassen StraßendatenWerdohl.csv --stammkunden Stammkunden_Daten.csv \
//     --online "Formularantworten 1.csv" --verkaeufe Datenaufnahme.csv --saison 2025 --probe
//
// Optionen:
//   --url URL            Server (Standard: PB_URL oder http://127.0.0.1:8090)
//   --strassen DATEI     Blatt "StraßendatenWerdohl"
//   --stammkunden DATEI  Blatt "Stammkunden_Daten"
//   --online DATEI       Blatt "Formularantworten 1"
//   --verkaeufe DATEI    Blatt "Datenaufnahme"  (braucht --saison)
//   --saison JAHR        Saison, in die die Verkäufe kommen (wird angelegt, falls nicht vorhanden; nicht aktiv)
//   --plz / --ort        für das Straßenverzeichnis (Standard: aus der aktiven Saison)
//   --probe              nur lesen und berichten, nichts schreiben
//
// Sicher bei Wiederholung: Straßen, Stammkunden und Online-Bestellungen werden nicht doppelt angelegt.
// Verkäufe werden nur in eine Saison importiert, die noch KEINE Verkäufe hat.
import { readFileSync } from "node:fs";
import { objekteLesen } from "./csv.mjs";
import { onlineBestellung, ohneHilfsfelder, stammkunde, strasse, verkaeufePlanen } from "./abbildung.mjs";

function argumente(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) continue;
    const name = k.slice(2);
    if (name === "probe") a.probe = true;
    else a[name] = argv[++i];
  }
  return a;
}

const opt = argumente(process.argv.slice(2));
const URL_ = (opt.url || process.env.PB_URL || "http://127.0.0.1:8090").replace(/\/+$/, "");
const PROBE = !!opt.probe;
const bericht = [];
const melde = (t) => {
  bericht.push(t);
  console.log(t);
};

async function api(method, pfad, token, body) {
  const r = await fetch(URL_ + pfad, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`${method} ${pfad}: ${r.status} ${JSON.stringify(d)}`);
    e.status = r.status;
    throw e;
  }
  return d;
}

async function alle(token, collection, filter = "") {
  const out = [];
  for (let seite = 1; ; seite++) {
    const q = new URLSearchParams({ page: String(seite), perPage: "500" });
    if (filter) q.set("filter", filter);
    const d = await api("GET", `/api/collections/${collection}/records?${q}`, token);
    out.push(...d.items);
    if (seite >= d.totalPages) break;
  }
  return out;
}

const lesen = (datei) => objekteLesen(readFileSync(datei, "utf8"));
const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

async function main() {
  if (!opt.strassen && !opt.stammkunden && !opt.online && !opt.verkaeufe) {
    console.log("Nichts zu tun. Siehe Kopf von tools/import/import.mjs für die Optionen.");
    return;
  }
  if (opt.verkaeufe && !opt.saison) throw new Error("--verkaeufe braucht --saison JAHR");

  melde(`Server: ${URL_}${PROBE ? "  (PROBELAUF – es wird nichts geschrieben)" : ""}`);
  const su = (
    await api("POST", "/api/collections/_superusers/auth-with-password", null, {
      identity: process.env.PB_SU_EMAIL,
      password: process.env.PB_SU_PASS,
    })
  ).token;

  const aktive = (await alle(su, "saisons")).find((s) => s.aktiv);
  const plz = opt.plz || aktive?.plz || "";
  const ort = opt.ort || aktive?.ort || "";
  const anlegen = async (c, daten) => (PROBE ? { id: "probe" } : api("POST", `/api/collections/${c}/records`, su, daten));

  // ---------- Straßen ----------
  if (opt.strassen) {
    const vorhanden = new Set((await alle(su, "strassen")).map((s) => norm(s.name) + "|" + s.plz));
    let neu = 0, doppelt = 0;
    for (const z of lesen(opt.strassen)) {
      const s = strasse(z, plz, ort);
      if (!s) continue;
      const k = norm(s.name) + "|" + s.plz;
      if (vorhanden.has(k)) { doppelt++; continue; }
      vorhanden.add(k);
      await anlegen("strassen", s);
      neu++;
    }
    melde(`Straßen: ${neu} neu, ${doppelt} schon vorhanden.`);
  }

  // ---------- Stammkunden ----------
  if (opt.stammkunden) {
    const vorhanden = new Set((await alle(su, "stammkunden")).map((k) => norm(k.name) + "|" + norm(k.adresse)));
    let neu = 0, doppelt = 0;
    for (const z of lesen(opt.stammkunden)) {
      const k = stammkunde(z);
      if (!k) continue;
      const key = norm(k.name) + "|" + norm(k.adresse);
      if (vorhanden.has(key)) { doppelt++; continue; }
      vorhanden.add(key);
      await anlegen("stammkunden", k);
      neu++;
    }
    melde(`Stammkunden: ${neu} neu, ${doppelt} schon vorhanden.`);
  }

  // ---------- Online-Bestellungen ----------
  const onlineNachZeitstempel = new Map(); // Originaltext des Zeitstempels -> id (für "Formular Import")
  if (opt.online) {
    const vorhanden = new Map((await alle(su, "online_bestellungen")).map((b) => [b.zeitstempel.replace("T", " ").slice(0, 19) + "|" + norm(b.name), b.id]));
    let neu = 0, doppelt = 0;
    for (const z of lesen(opt.online)) {
      const b = onlineBestellung(z);
      if (!b) continue;
      const key = b.zeitstempel.replace("T", " ").slice(0, 19) + "|" + norm(b.name);
      if (vorhanden.has(key)) {
        onlineNachZeitstempel.set(b._roh_zeitstempel, vorhanden.get(key));
        doppelt++;
        continue;
      }
      const r = await anlegen("online_bestellungen", ohneHilfsfelder(b));
      vorhanden.set(key, r.id);
      onlineNachZeitstempel.set(b._roh_zeitstempel, r.id);
      neu++;
    }
    melde(`Online-Bestellungen: ${neu} neu, ${doppelt} schon vorhanden.`);
  }

  // ---------- Verkäufe ----------
  if (opt.verkaeufe) {
    const jahr = Number(opt.saison);
    const plan = verkaeufePlanen(lesen(opt.verkaeufe));
    melde(`Verkäufe in der Datei: ${plan.datensaetze.length} (davon Lieferung: ${plan.datensaetze.filter((v) => v.lieferung).length}).`);
    for (const w of plan.warnungen) melde("  ⚠️ " + w);

    let saison = (await alle(su, "saisons", `jahr=${jahr}`))[0];
    if (!saison) {
      melde(`Saison ${jahr} wird angelegt (nicht aktiv).`);
      saison = await anlegen("saisons", {
        jahr, aktiv: false, startbestand: plan.datensaetze.length, baumnr_max: plan.baumnrMax,
        preis_min: 0, preis_max: plan.preisMax, plz, ort,
      });
    } else {
      const schonDa = (await api("GET", `/api/collections/verkaeufe/records?perPage=1&filter=${encodeURIComponent(`saison="${saison.id}"`)}`, su)).totalItems;
      if (schonDa > 0) throw new Error(`Saison ${jahr} hat schon ${schonDa} Verkäufe – Import abgebrochen, damit nichts doppelt wird.`);
      if (!PROBE && (saison.baumnr_max < plan.baumnrMax || saison.preis_max < plan.preisMax)) {
        await api("PATCH", `/api/collections/saisons/records/${saison.id}`, su, {
          baumnr_max: Math.max(saison.baumnr_max, plan.baumnrMax),
          preis_max: Math.max(saison.preis_max, plan.preisMax),
        });
      }
    }

    // Fahrer zuordnen (fehlende anlegen)
    const fahrer = new Map((await alle(su, "fahrer")).map((f) => [norm(f.name), f.id]));
    for (const name of plan.fahrerNamen) {
      if (fahrer.has(norm(name))) continue;
      const f = await anlegen("fahrer", { name, aktiv: true });
      fahrer.set(norm(name), f.id);
      melde(`Fahrer „${name}“ angelegt.`);
    }

    let ok = 0;
    const fehler = [];
    for (const v of plan.datensaetze) {
      const daten = {
        ...ohneHilfsfelder(v),
        saison: saison.id,
        fahrer: v._fahrer.map((n) => fahrer.get(norm(n))).filter(Boolean),
        online_bestellung: (v._formular && onlineNachZeitstempel.get(v._formular)) || "",
        geraet: "Import",
      };
      try {
        await anlegen("verkaeufe", daten);
        ok++;
      } catch (e) {
        fehler.push(`Zeile ${v._zeile}: ${e.message}`);
      }
    }
    melde(`Verkäufe übernommen: ${ok}${fehler.length ? `, FEHLER: ${fehler.length}` : ""}.`);
    for (const f of fehler) melde("  ❌ " + f);
    if (fehler.length) process.exitCode = 1;
  }

  melde(PROBE ? "Probelauf beendet – es wurde nichts geschrieben." : "Import beendet.");
}

main().catch((e) => {
  console.error("Abbruch:", e.message);
  process.exitCode = 1;
});
