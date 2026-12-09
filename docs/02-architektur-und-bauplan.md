# 02 – Architektur und Bauplan

| | |
|---|---|
| Version | 0.1 (Entwurf) |
| Stand | 09.12.2026 |

## 1. Grundsatzentscheidung

**„Lokal“ heißt hier: Jedes Gerät hat eine eigene Datenbank, und ein eigener kleiner Server gleicht sie ab.**
Ohne zentralen Abgleich geht es nicht: Was am Stand verkauft wird, muss auf dem Handy des Fahrers erscheinen.
Rein lokal ohne Server würde nur funktionieren, wenn alle Geräte im selben WLAN wären. Die Fahrer sind aber in der Stadt unterwegs.

### Verglichene Varianten

| Variante | Android | iOS | Aufwand | Bewertung |
|---|---|---|---|---|
| **A) PWA (Web-App zum „Installieren“) + eigener Sync-Server** | ✅ | ✅ (ab iOS 16.4 gut) | gering | **Empfehlung**: ein Code für alles, kein App Store, Updates sofort |
| B) Flutter- oder React-Native-App + Server | ✅ | ✅ | mittel–hoch | Mehr Aufwand. Für iOS wäre ein Apple-Developer-Konto (99 €/Jahr) und TestFlight/App Store nötig |
| C) PWA jetzt, später mit **Capacitor** als native App verpacken | ✅ | ✅ | gering + optional | Bleibt als Ausweg offen, falls eine native Funktion fehlt |

→ **Wir bauen A und halten C offen.**

## 2. Zielarchitektur

```
┌──────────────────────────┐        HTTPS / Realtime        ┌─────────────────────────────┐
│  Handy/Tablet (PWA)      │  <──────────────────────────>  │  Sync-Server: PocketBase    │
│  - UI (Svelte/TS)        │                                │  - SQLite-Datenbank         │
│  - lokale DB (IndexedDB  │   Offline-Warteschlange,       │  - Login, Rollen, Regeln    │
│    via Dexie)            │   Abgleich bei Netz            │  - Hooks (Baumnr., Status)  │
│  - Karte (Leaflet+OSM)   │                                │  - Admin-Oberfläche         │
└──────────────────────────┘                                │  - tägliches Backup         │
        │ sumupmerchant://                                  └─────────────────────────────┘
        ▼                                                     läuft auf: eigenem Unraid-Server
   SumUp-App (Kartenzahlung)                                 als Docker-Container (Tunnel/Proxy)
```

### Bausteine

| Baustein | Technik | Begründung |
|---|---|---|
| Frontend | **SvelteKit** (statisch gebaut) + TypeScript | schlank, schnell auf älteren Handys, einfache Formularlogik |
| PWA/Offline | `vite-plugin-pwa` (Service Worker) | App startet ohne Netz, ist installierbar |
| Lokale DB | **Dexie.js** (IndexedDB) | bewährt, Abfragen und Indizes, reicht für tausende Datensätze |
| Backend | **PocketBase** (eine Datei, Go) | SQLite, Login, Zugriffsregeln, Realtime-Abos, Admin-UI und Backups eingebaut; läuft auf einem Raspberry Pi |
| Karte | **Leaflet** + OpenStreetMap-Kacheln | kostenlos, ohne Google |
| Geokodierung | Straßenverzeichnis mit Koordinaten (einmalig ermittelt) + Nominatim/Photon für Hausnummern, über den Server mit Cache | wenige Abfragen, funktioniert notfalls auch nur mit Straßen-Mittelpunkt |
| Diagramme | Chart.js | einfach, deckt Säulen- und Balkendiagramme ab |
| Navigation | Link `geo:`/`maps:` bzw. Google/Apple-Maps-URL | öffnet die Navi-App des Fahrers |
| Kartenzahlung | SumUp-Deep-Link `sumupmerchant://pay/1.0` mit Rücksprung in die PWA | wie heute, braucht einen **eigenen Affiliate-Key** |
| Tests | Vitest (Logik), Playwright (Abläufe) | – |
| CI | GitHub Actions: Build, Tests, Release | – |

## 3. Datenbank (PocketBase-Collections)

| Collection | Wichtige Felder |
|---|---|
| `saisons` | jahr, aktiv, startbestand, baumnr_max, preis_min, preis_max, plz, ort |
| `verkaeufe` | saison, lfd_nr, baum_nr, lieferung, name, adresse, lat, lng, notiz, email, preis, bezahlart, geld_erhalten, bezahlt, status, fahrer (Relation), tour_pos, zeit_neu, zeit_verladen, zeit_geliefert, online_bestellung, stammkunde, erstellt_von_geraet, **version** |
| `stammkunden` | name, adresse, lat, lng, email, notiz |
| `strassen` | name, stadtteil, plz, ort, lat, lng |
| `online_bestellungen` | zeitstempel, name, adresse, email, verkauf (eindeutig) |
| `fahrer` | name, aktiv |
| `users` | Login je Person/Gerät, rolle (verkauf/fahrer/admin), fahrer (Relation), kassengeraet |

**Berechnete Werte** (Wechselgeld, Bestand, Statistiken) werden nicht gespeichert, sondern im Client bzw. per View berechnet.

**Server-Regeln** (PocketBase API-Rules + Hooks):
- Löschen nur für Admin.
- Statuswechsel nur gültig in der Folge neu → verladen → geliefert, plus Rücksetzen. Verladen und Zustellen nur für die Rolle Fahrer.
- `baum_nr` ist **eindeutig je Saison** (Unique-Index).

## 4. Offline-Sync – die kritischen Punkte

1. **Änderungswarteschlange:** Jede Änderung wird zuerst lokal gespeichert und in eine Outbox geschrieben. Bei Netz wird sie gesendet, danach holt die App alles mit `updated > letzter Abgleich` und abonniert Realtime-Änderungen.
2. **IDs:** Neue Datensätze bekommen sofort eine ID auf dem Gerät. Es gibt kein Warten auf den Server.
3. **Konflikte:** Feldweise „letzte Änderung gewinnt“. Ausnahme Status: Der Server lehnt ungültige Übergänge ab, zum Beispiel „zugestellt“ für einen Baum, den ein anderer Fahrer verladen hat. Die App zeigt das an.
4. **Baumnummern offline:** Das ist die Schwachstelle der heutigen App (MAX+1 auf mehreren Geräten). Lösungsvorschlag:
   - **online** (Normalfall am Stand): Die nächste Nummer wird beim Server reserviert, sie ist sofort eindeutig.
   - **offline**: Das Gerät nimmt eine Nummer aus einem vorab reservierten **Nummernblock** (z. B. 5 Nummern je Gerät). Ist der Block leer, wird die Nummer als „vorläufig“ markiert und beim Sync vergeben.
   - Der Unique-Index auf dem Server verhindert Doppelungen in jedem Fall.
5. **Tourreihenfolge** betrifft nur Datensätze des eigenen Fahrers, daher gibt es praktisch keine Konflikte.

## 5. Betrieb (Hosting) – **entschieden: eigener Unraid-Server**

- **Docker-Container** auf Unraid. PocketBase und die PWA (statische Dateien) laufen in **einem** Container. Die Vorlage liegt in `backend/`: `Dockerfile` plus Unraid-Template oder `docker-compose`.
- **Daten** liegen in `/mnt/user/appdata/weihnachtsbaum/pb_data` (SQLite + Uploads).
- **Erreichbarkeit von unterwegs:** Die Fahrer sind im Mobilfunknetz, der Server muss also von außen per **HTTPS** erreichbar sein. Dafür gibt es drei Möglichkeiten:
  1. **Cloudflare Tunnel** (Empfehlung): Es wird kein Port am Router geöffnet, HTTPS gibt es automatisch und eine eigene Domain lässt sich nutzen. Daten laufen dabei durch Cloudflare (nur Transport, keine Speicherung).
  2. Reverse Proxy (z. B. Nginx Proxy Manager / SWAG, falls schon vorhanden) + Let's Encrypt + Portweiterleitung 443.
  3. Tailscale auf allen Handys: sehr sicher, aber jedes Fahrer-Handy braucht die Tailscale-App.
- **Backup:** Den täglichen PocketBase-Backup-Job im Array ablegen, dazu die vorhandene Unraid-Sicherung (z. B. Appdata Backup) nutzen.
- **Ausfallsicherheit:** Fällt Unraid oder der Internetanschluss aus, arbeiten die Geräte offline weiter und gleichen später ab.

Zu klären: Gibt es schon einen Reverse Proxy oder Cloudflare auf dem Unraid-Server, und gibt es eine eigene Domain?

## 6. Bauplan (Phasen)

| Phase | Inhalt | Ergebnis |
|---|---|---|
| **0 – Setup** | GitHub-Repo, Projektstruktur, CI, Entscheidung Hosting | leeres, baubares Projekt |
| **1 – Backend** | PocketBase-Collections, Regeln, Hooks (Baumnummer, Status), Seed-Daten, Backup | Server lokal lauffähig |
| **2 – App-Grundgerüst** | PWA-Shell, Login, Geräteeinstellungen/Rollen, lokale DB, Sync-Grundlage | installierbare App, Daten kommen an |
| **3 – Verkauf** | Erfassungsformular mit allen Regeln (F-VK), Stammkunden-Vorschläge, Straßensuche, Wechselgeld, SumUp-Link | Verkauf am Stand möglich |
| **4 – Auslieferung** | Karte + Listen, verladen/zustellen/zurücksetzen (Mehrfachauswahl), Tourreihenfolge, Navigation | Fahrer-Ablauf komplett |
| **5 – Admin** | Übersichten, Karten, Bestand, Diagramme, Löschen, Stammdaten, Export/Import | Funktionsgleichheit mit AppSheet |
| **6 – Offline härten** | Konfliktfälle, Nummernblöcke, Sync-Anzeige, automatisierte Tests mit mehreren Geräten | Abnahmekriterium 2 erfüllt |
| **7 – Migration und Probelauf** | Import aus CSV-Export, Probelauf mit Kopien, Schulung (1 Seite Anleitung) | bereit für den Echtbetrieb |
| **8 – optional** | Capacitor-Verpackung, Backlog-Funktionen | – |

Phasen 1–5 sind der Funktionsumfang von heute. Danach folgt der Probelauf **parallel** zur AppSheet-App, ohne Eingriff in die AppSheet-App und ohne Schreiben in das produktive Google Sheet.

## 7. Repository-Struktur

```
weihnachtsbaum-app/
├── README.md
├── docs/
│   ├── 01-lastenheft.md
│   ├── 02-architektur-und-bauplan.md
│   └── 03-appsheet-ist-analyse.md
├── backend/               # PocketBase: pb_migrations/, pb_hooks/, Dockerfile
├── app/                   # SvelteKit-PWA
├── tools/import/          # CSV-Import aus Google-Sheet-Export
└── .github/workflows/     # CI
```

## 8. Offene Fragen an dich

1. ~~Hosting~~ → **Unraid** (entschieden). Offen: Zugang von außen per Cloudflare Tunnel, Reverse Proxy oder Tailscale? Gibt es eine Domain?
2. **Anmeldung:** Ein Login je Person oder je Gerät? Reicht für Admin ein PIN?
3. **Online-Bestellungen:** Bleibt das Google-Formular vorerst (Import per CSV), oder soll gleich ein eigenes Bestellformular kommen?
4. **SumUp:** Wer hat Zugang zum SumUp-Händlerkonto, um einen eigenen Affiliate-Key anzulegen?
5. **Alte Daten:** Sollen vergangene Saisons übernommen werden oder nur Stammkunden und Straßen?
6. **Zeitplan:** Umstieg zur Saison 2027, oder schon früher ein Teil-Einsatz?
