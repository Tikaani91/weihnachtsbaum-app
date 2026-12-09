# Weihnachtsbaum-App

Offline-fähige App für den Weihnachtsbaumverkauf: Verkauf am Stand, Auslieferung durch Fahrer, Bestand und Auswertung.
Sie ersetzt die bisherige AppSheet-App und kommt ohne Google als Datenquelle aus.

- läuft als installierbare Web-App (PWA) auf Android und iOS
- eigene Datenbank auf dem Gerät und auf einem eigenen Sync-Server (PocketBase)
- Karten über OpenStreetMap, Kartenzahlung über SumUp

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [docs/01-lastenheft.md](docs/01-lastenheft.md) | Anforderungen (was die App können muss) |
| [docs/02-architektur-und-bauplan.md](docs/02-architektur-und-bauplan.md) | Technik, Datenbank, Sync, Phasenplan, offene Fragen |
| [docs/03-appsheet-ist-analyse.md](docs/03-appsheet-ist-analyse.md) | Analyse der bisherigen AppSheet-App 2.0 |
| [docs/04-betrieb-unraid.md](docs/04-betrieb-unraid.md) | Installation und Betrieb auf Unraid |
| [docs/05-umstieg-und-probelauf.md](docs/05-umstieg-und-probelauf.md) | Datenübernahme aus dem Google Sheet, Probelauf, Umstieg |
| [docs/06-kurzanleitung.md](docs/06-kurzanleitung.md) | Kurzanleitung für Verkauf, Fahrer und Admin (zum Ausdrucken) |

## Aufbau

| Ordner | Inhalt |
|---|---|
| `backend/pb_migrations` | Datenbank-Schema (Collections, Rechte) und Startdaten |
| `backend/pb_hooks` | Server-Regeln: Statuswechsel, Rollen, Baumnummern; Fachlogik in `lib/regeln.js` |
| `backend/test` | Regeltests (`node --test backend/test/regeln.test.mjs`) und Integrationstest |
| `app/` | Die App (Svelte 5 + Vite, PWA): lokale Datenbank `src/lib/db.ts`, Abgleich `src/lib/sync.ts` |
| `tools/import/` | Import der CSV-Exporte aus dem Google Sheet |
| `backend/Dockerfile`, `docker-compose.yml` | Container für Unraid (baut App und Server zusammen) |

## Entwickeln

```powershell
cd app; npm install; npm run dev
```

Die App läuft dann unter http://localhost:5173. Sie leitet `/api` an einen lokalen PocketBase-Server auf Port 8099 weiter (anderer Port: Umgebungsvariable `PB_DEV_URL`).
Tests: `npm test` (App) und `node --test backend/test/regeln.test.mjs` (Regeln).
Testdaten für einen frisch gestarteten lokalen Server: `node backend/test/testdaten.mjs` (siehe Kopf der Datei).

## Status

- ✅ Phase 0/1: Server (PocketBase 0.40.6) mit Schema, Regeln und Tests
- ✅ Phase 2: App-Grundgerüst: Login, Rollen-Menü, Einstellungen, lokale Datenbank, Offline-Abgleich mit Live-Updates, Bestand
- ✅ Phase 3: Verkauf erfassen/bearbeiten: Lieferung ja/nein, Baumnummern-Vorrat (auch offline eindeutig), Stammkunden-Vorschläge, Straßensuche, Online-Bestellungen, Wechselgeld, SumUp-Kartenzahlung mit Rücksprung
- ✅ Phase 4: Auslieferung: Karte (OpenStreetMap) mit farbigen Markern, Bäume ankreuzen und verladen, Meine Fahrt mit Tourreihenfolge (↑/↓), Zugestellt, zurück auf neu, Navigation (Google/Apple), automatische Kartenpositionen
- ✅ Phase 5: Admin-Übersicht: Liste mit Suche/Filter/Löschen, Karten (unterwegs/neu/alle), Zahlen und Diagramme (Status, Beladung, Fahrerwertung, Umsatz bar/Karte), Stammdaten (Saison, Fahrer, Stammkunden, Straßen), CSV-Export, Status-Korrektur durch Admin
- ✅ Phase 6: Offline-Betrieb abgesichert: kein Datenverlust bei abgelaufener Anmeldung oder abgelehnten Einträgen, „zwei Fahrer, ein Baum“, Mehrgeräte-Test gegen echten Server
- ✅ Phase 7: Import-Werkzeug für das Google Sheet, Umstiegsplan, Probelauf-Checkliste, Kurzanleitung
- ⏳ Probelauf auf Unraid mit echten Geräten (siehe docs/05)
