// Testdaten für die lokale Entwicklung in einen LEEREN Server schreiben (nie gegen Produktion!).
// Aufruf: PB_URL=http://127.0.0.1:8099 PB_SU_EMAIL=... PB_SU_PASS=... node backend/test/testdaten.mjs
// Danach Login z. B. mit verkauf@test.local / Test-Passwort-123
const URL_ = process.env.PB_URL || "http://127.0.0.1:8099";
const pw = "Test-Passwort-123";

async function api(method, path, token, body) {
  const r = await fetch(URL_ + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(d)}`);
  return d;
}

const su = (await api("POST", "/api/collections/_superusers/auth-with-password", null, {
  identity: process.env.PB_SU_EMAIL,
  password: process.env.PB_SU_PASS,
})).token;

const saison = (await api("GET", "/api/collections/saisons/records?filter=aktiv%3Dtrue", su)).items[0];
await api("PATCH", `/api/collections/saisons/records/${saison.id}`, su, { startbestand: 250, sumup_affiliate_key: "TEST-KEY" });

const fA = await api("POST", "/api/collections/fahrer/records", su, { name: "Fahrer A", aktiv: true });
await api("POST", "/api/collections/fahrer/records", su, { name: "Fahrer B", aktiv: true });

for (const [email, rolle, fahrer] of [
  ["verkauf@test.local", "verkauf", ""],
  ["fahrer@test.local", "fahrer", fA.id],
  ["admin@test.local", "admin", ""],
]) {
  await api("POST", "/api/collections/users/records", su, { email, password: pw, passwordConfirm: pw, rolle, fahrer, verified: true });
}

for (const [name, stadtteil] of [
  ["Hauptstraße", "Werdohl"],
  ["Am Hagen", "Eveking"],
  ["Bahnhofstraße", "Werdohl"],
  ["Kleinhammer", "Kleinhammer"],
]) {
  await api("POST", "/api/collections/strassen/records", su, { name, stadtteil, plz: "58791", ort: "Werdohl" });
}

await api("POST", "/api/collections/stammkunden/records", su, {
  name: "Meier",
  adresse: "Am Hagen 12, 58791 Werdohl",
  email: "meier@example.org",
  notiz: "Carport",
});
await api("POST", "/api/collections/online_bestellungen/records", su, {
  zeitstempel: "2026-12-05 10:00:00.000Z",
  name: "Schulz",
  adresse: "Bahnhofstraße 4, 58791 Werdohl",
  email: "schulz@example.org",
});
console.log("Testdaten angelegt.");
