// Integrationstest gegen einen laufenden, LEEREN PocketBase-Server (nie gegen Produktion!).
// Aufruf:  PB_URL=http://127.0.0.1:8099 PB_SU_EMAIL=... PB_SU_PASS=... node backend/test/integration.mjs
import assert from "node:assert/strict";

const URL_ = process.env.PB_URL || "http://127.0.0.1:8099";
const SU_EMAIL = process.env.PB_SU_EMAIL;
const SU_PASS = process.env.PB_SU_PASS;
if (!SU_EMAIL || !SU_PASS) throw new Error("PB_SU_EMAIL und PB_SU_PASS setzen");

async function api(method, path, token, body) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
const ok = (r, msg) => { assert.ok(r.status < 300, `${msg}: ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
const fail = (r, status, msg) => assert.equal(r.status, status, `${msg}: erwartet ${status}, bekam ${r.status} ${JSON.stringify(r.data)}`);

let schritt = 0;
const log = (t) => console.log(`✔ ${++schritt}. ${t}`);

// --- Superuser ---
const su = ok(await api("POST", "/api/collections/_superusers/auth-with-password", null, { identity: SU_EMAIL, password: SU_PASS }), "Superuser-Login").token;

// --- Stammdaten ---
const f1 = ok(await api("POST", "/api/collections/fahrer/records", su, { name: "Fahrer A", aktiv: true }), "Fahrer A");
const f2 = ok(await api("POST", "/api/collections/fahrer/records", su, { name: "Fahrer B", aktiv: true }), "Fahrer B");
const pw = "Test-Passwort-123";
const mkUser = async (email, rolle, fahrer, kasse) =>
  ok(await api("POST", "/api/collections/users/records", su, { email, password: pw, passwordConfirm: pw, rolle, fahrer, kassengeraet: !!kasse, verified: true }), "User " + email);
await mkUser("verkauf@test.local", "verkauf");
await mkUser("fa@test.local", "fahrer", f1.id);
await mkUser("fb@test.local", "fahrer", f2.id);
await mkUser("kasse@test.local", "verkauf", "", true);
const login = async (email) => ok(await api("POST", "/api/collections/users/auth-with-password", null, { identity: email, password: pw }), "Login " + email);
const vk = await login("verkauf@test.local");
const fa = await login("fa@test.local");
const fb = await login("fb@test.local");
const kasse = await login("kasse@test.local");
log("Fahrer und Benutzer angelegt, Login funktioniert");

// --- Ohne Login kein Zugriff ---
const anon = await api("GET", "/api/collections/verkaeufe/records", null);
assert.equal(anon.data.items?.length ?? 0, 0);
fail(await api("POST", "/api/collections/verkaeufe/records", null, { lieferung: false, preis: 30 }), 400, "Anlegen ohne Login");
log("Ohne Login: keine Daten, kein Anlegen");

// --- Mitnahme ---
const m = ok(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: false, preis: 35, bezahlart: "bar", geld_erhalten: 40, bezahlt: true }), "Mitnahme");
assert.equal(m.status, "geliefert");
assert.equal(m.lfd_nr, 1);
assert.ok(m.saison && m.zeit_neu);
log("Mitnahme: Status geliefert, lfd. Nr. 1, Saison und Zeitpunkt gesetzt");

// --- Lieferung: Pflichtfelder ---
fail(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: true, preis: 40 }), 400, "Lieferung ohne Pflichtfelder");
fail(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: true, baum_nr: 271, name: "X", adresse: "Y" }), 400, "Baumnr > 270");
fail(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: false, preis: 150 }), 400, "Preis > 100");
log("Pflichtfelder, Baumnummer-Grenze und Preisgrenze werden geprüft");

// --- Baumnummern reservieren ---
const res1 = ok(await api("POST", "/api/wb/baumnummern", vk.token, { anzahl: 3, geraet: "Kasse 1" }), "Reservierung 1");
const res2 = ok(await api("POST", "/api/wb/baumnummern", kasse.token, { anzahl: 2, geraet: "Kasse 2" }), "Reservierung 2");
assert.deepEqual(res1.nummern, [1, 2, 3]);
assert.deepEqual(res2.nummern, [4, 5]);
fail(await api("POST", "/api/wb/baumnummern", null, { anzahl: 1 }), 401, "Reservierung ohne Login");
log("Baumnummern-Blöcke je Gerät überschneiden sich nicht (1–3, 4–5)");

// --- Lieferungen anlegen ---
const neu = async (nr, name) =>
  ok(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: true, baum_nr: nr, name, adresse: `Teststr. ${nr}, 58791 Werdohl`, preis: 45, bezahlart: "karte" }), "Lieferung " + nr);
const l1 = await neu(1, "Kunde 1");
const l2 = await neu(2, "Kunde 2");
const l3 = await neu(4, "Kunde 4");
assert.equal(l1.status, "neu");
assert.equal(l3.lfd_nr, 4);
fail(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: true, baum_nr: 2, name: "Doppelt", adresse: "Z" }), 400, "doppelte Baumnummer");
log("Lieferungen haben Status neu; doppelte Baumnummer wird abgelehnt");

// --- Statusstatus "geliefert" beim Anlegen ignorieren ---
const trick = ok(await api("POST", "/api/collections/verkaeufe/records", vk.token, { lieferung: true, baum_nr: 5, name: "K5", adresse: "A 5", status: "geliefert" }), "Lieferung mit falschem Status");
assert.equal(trick.status, "neu");
log("Beim Anlegen wird der Status immer aus „Lieferung“ abgeleitet");

// --- Verladen ---
const patch = (tok, id, body) => api("PATCH", `/api/collections/verkaeufe/records/${id}`, tok, body);
fail(await patch(vk.token, l1.id, { status: "verladen" }), 403, "Verkauf darf nicht verladen");
const v1 = ok(await patch(fa.token, l1.id, { status: "verladen" }), "Fahrer A verlädt 1");
const v2 = ok(await patch(fa.token, l2.id, { status: "verladen" }), "Fahrer A verlädt 2");
const v3 = ok(await patch(fb.token, l3.id, { status: "verladen" }), "Fahrer B verlädt 4");
assert.deepEqual(v1.fahrer, [f1.id]);
assert.equal(v1.tour_pos, 1);
assert.equal(v2.tour_pos, 2);
assert.equal(v3.tour_pos, 1);
assert.ok(v1.zeit_verladen);
log("Verladen: nur Fahrer, Fahrer automatisch eingetragen, Tourreihenfolge je Fahrer 1, 2 / 1");

// --- Zustellen ---
fail(await patch(vk.token, l1.id, { status: "geliefert" }), 403, "Verkauf darf nicht zustellen");
const g1 = ok(await patch(fa.token, l1.id, { status: "geliefert" }), "Zugestellt");
assert.equal(g1.tour_pos, 0);
assert.ok(g1.zeit_geliefert);
fail(await patch(fa.token, l1.id, { status: "neu" }), 403, "geliefert -> neu nur Admin");
log("Zustellen: nur Fahrer, Zeitpunkt gesetzt, Tourreihenfolge 0, Rückweg nur Admin");

// --- Zurück auf neu ---
const r2 = ok(await patch(vk.token, l2.id, { status: "neu" }), "Zurück auf neu");
assert.deepEqual(r2.fahrer, []);
assert.equal(r2.zeit_verladen, "");
assert.equal(r2.tour_pos, 0);
log("Zurück auf neu: Fahrer und Zeitpunkte geleert");

// --- Fahrer-Zuordnung durch Verkauf verboten ---
fail(await patch(vk.token, l3.id, { fahrer: [f1.id] }), 403, "Verkauf ändert Fahrer");
log("Fahrer-Zuordnung darf Verkauf nicht ändern");

// --- Löschen nur Admin ---
fail(await api("DELETE", `/api/collections/verkaeufe/records/${l2.id}`, fa.token), 404, "Fahrer löscht");
const adm = await mkUser("admin@test.local", "admin");
const ad = await login("admin@test.local");
const del = await api("DELETE", `/api/collections/verkaeufe/records/${l2.id}`, ad.token);
assert.equal(del.status, 204, JSON.stringify(del.data));
log("Löschen: Fahrer nein, Admin ja");

// --- Profil-Regeln ---
const users = (tok, id, body) => api("PATCH", `/api/collections/users/records/${id}`, tok, body);
ok(await users(vk.token, vk.record.id, { rolle: "fahrer" }), "Verkauf -> Fahrer");
fail(await users(vk.token, vk.record.id, { rolle: "admin" }), 403, "Selbst zum Admin");
fail(await users(kasse.token, kasse.record.id, { rolle: "fahrer" }), 403, "Kassengerät wechselt Rolle");
fail(await users(vk.token, vk.record.id, { kassengeraet: true }), 403, "Kassengerät-Flag selbst setzen");
const fremd = await api("GET", `/api/collections/users/records/${fa.record.id}`, vk.token);
assert.equal(fremd.status, 404);
ok(await users(ad.token, kasse.record.id, { kassengeraet: false }), "Admin ändert Kassengerät");
log("Profil: Rolle Verkauf↔Fahrer selbst, Admin/Kassengerät nur durch Admin, fremde Profile unsichtbar");

// --- Saison nur Admin ---
const saisonId = m.saison;
fail(await api("PATCH", `/api/collections/saisons/records/${saisonId}`, vk.token, { startbestand: 999 }), 404, "Saison ändern als Verkauf");
ok(await api("PATCH", `/api/collections/saisons/records/${saisonId}`, ad.token, { startbestand: 300 }), "Saison ändern als Admin");
log("Saison-Einstellungen nur durch Admin änderbar");

// --- Fahrer tragen sich selbst ein ---
const neuF = ok(await api("POST", "/api/collections/fahrer/records", vk.token, { name: "  Neuer   Fahrer ", aktiv: false }), "Fahrer selbst anlegen");
assert.equal(neuF.name, "Neuer Fahrer");
assert.equal(neuF.aktiv, true);
fail(await api("POST", "/api/collections/fahrer/records", fa.token, { name: "neuer fahrer" }), 400, "Doppelter Fahrer");
fail(await api("POST", "/api/collections/fahrer/records", null, { name: "Gast" }), 400, "Fahrer ohne Login");
fail(await api("PATCH", `/api/collections/fahrer/records/${neuF.id}`, vk.token, { aktiv: false }), 404, "Fahrer ändern als Verkauf");
log("Fahrer können sich selbst eintragen (ohne Doppelte), ändern nur Admin");

// --- Selbstregistrierung mit Freigabe ---
const neuEmail = `reg-${Date.now()}@test.local`;
ok(await api("POST", "/api/collections/users/records", null, {
  email: neuEmail, password: pw, passwordConfirm: pw, name: "Neu", rolle: "admin", freigegeben: true, kassengeraet: true,
}), "Registrierung");
let reg = await login(neuEmail);
assert.equal(reg.record.freigegeben, false);
assert.equal(reg.record.rolle, "verkauf");
assert.equal(reg.record.kassengeraet, false);
assert.equal((await api("GET", "/api/collections/verkaeufe/records", reg.token)).data.items.length, 0);
assert.equal((await api("GET", "/api/collections/saisons/records", reg.token)).data.items.length, 0);
fail(await api("POST", "/api/collections/verkaeufe/records", reg.token, { lieferung: false, preis: 30 }), 400, "Anlegen ohne Freigabe");
fail(await api("POST", "/api/wb/baumnummern", reg.token, { anzahl: 1 }), 403, "Baumnummern ohne Freigabe");
fail(await api("POST", "/api/collections/fahrer/records", reg.token, { name: "Unfreigegeben" }), 400, "Fahrer ohne Freigabe");
fail(await users(reg.token, reg.record.id, { freigegeben: true }), 403, "Selbst freigeben");
log("Registrierung: Konto entsteht als Verkauf, ohne Freigabe keine Daten, selbst freigeben verboten");

const sichtbar = ok(await api("GET", `/api/collections/users/records/${reg.record.id}`, ad.token), "Admin sieht Konto");
assert.equal(sichtbar.email, neuEmail); // Admin sieht die E-Mail (manageRule)
ok(await users(ad.token, reg.record.id, { freigegeben: true, rolle: "fahrer" }), "Admin gibt frei");
reg = await login(neuEmail);
assert.equal(reg.record.freigegeben, true);
assert.ok((await api("GET", "/api/collections/verkaeufe/records", reg.token)).data.items.length > 0);
ok(await users(ad.token, reg.record.id, { freigegeben: false }), "Admin sperrt");
assert.equal((await api("GET", "/api/collections/verkaeufe/records", reg.token)).data.items.length, 0);
log("Freigabe durch Admin: danach Zugriff; Sperren nimmt ihn wieder weg");

console.log(`\nAlle ${schritt} Prüfungen bestanden.`);
void adm;
