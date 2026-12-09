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

## Aufbau

| Ordner | Inhalt |
|---|---|
| `backend/pb_migrations` | Datenbank-Schema (Collections, Rechte) und Startdaten |
| `backend/pb_hooks` | Server-Regeln: Statuswechsel, Rollen, Baumnummern; Fachlogik in `lib/regeln.js` |
| `backend/test` | Regeltests (`node --test backend/test/regeln.test.mjs`) und Integrationstest |
| `backend/Dockerfile`, `docker-compose.yml` | Container für Unraid |

## Status

- ✅ Phase 0/1: Server (PocketBase 0.40.6) mit Schema, Regeln und Tests
- ⏳ Phase 2: App-Grundgerüst (PWA)
