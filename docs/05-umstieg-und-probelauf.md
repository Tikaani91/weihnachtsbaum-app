# 05 – Umstieg von AppSheet und Probelauf

Grundsatz: **Die AppSheet-App und das Google Sheet bleiben unverändert**, bis die neue App im Probelauf bestanden hat.
Alles unten liest das Sheet nur, es schreibt nichts hinein.

## 1. Daten aus dem Google Sheet exportieren (nur lesen)

Im Google Sheet `Datenaufnahme` jedes Blatt einzeln als CSV herunterladen: *Datei → Herunterladen → Kommagetrennte Werte (.csv)*. Dabei wird immer das gerade geöffnete Blatt exportiert.

| Blatt | Datei (Vorschlag) | Inhalt |
|---|---|---|
| StraßendatenWerdohl | `strassen.csv` | Straßenverzeichnis |
| Stammkunden_Daten | `stammkunden.csv` | Stammkunden |
| Formularantworten 1 | `online.csv` | Online-Bestellungen |
| Datenaufnahme | `verkaeufe.csv` | Verkäufe der Saison (optional, als Vorsaison) |

⚠️ Die Dateien enthalten **Kundendaten**: nicht per Mail verschicken, nicht ins GitHub-Repo legen (die `.gitignore` schließt CSV-Dateien aus). Nach dem Import löschen.

## 2. Import in den Unraid-Server

Am PC mit Node.js (ab Version 22), im Repo-Ordner:

```powershell
$env:PB_SU_EMAIL = "admin@…"; $env:PB_SU_PASS = "…"
node tools/import/import.mjs --url https://baum.deine-domain.de --strassen strassen.csv --stammkunden stammkunden.csv --online online.csv --verkaeufe verkaeufe.csv --saison 2025 --probe
```

1. **Erst mit `--probe`**: Das schreibt nichts und zeigt, was passieren würde, inklusive Warnungen. Zum Beispiel: doppelte Baumnummern bekommen eine neue Nummer, die alte steht dann in der Notiz.
2. Passt alles, denselben Befehl **ohne `--probe`** ausführen.
3. Ein zweiter Lauf legt nichts doppelt an. Verkäufe werden nur in eine Saison importiert, die noch leer ist.

Hinweise:
- Die Vorsaison wird **nicht aktiv** angelegt. Aktiv bleibt die Saison, in der verkauft wird, also z. B. 2026 mit eigenem Startbestand.
- Die Kartenpositionen ermittelt der Server danach im Hintergrund, etwa 25 Adressen pro Minute.
- Benutzerkonten legt der Admin im Dashboard an (`/_/` → users), siehe [04-betrieb-unraid.md](04-betrieb-unraid.md).

## 3. Probelauf (parallel zur AppSheet-App)

Ziel: die Abnahmekriterien aus dem [Lastenheft](01-lastenheft.md) (Kapitel 8) mit echten Geräten prüfen, **ohne** den laufenden Verkauf zu stören.

Vorbereitung:
- [ ] Server auf Unraid läuft, per HTTPS erreichbar (Cloudflare Tunnel o. Ä.)
- [ ] Testsaison anlegen, z. B. „2099“, und aktiv schalten, damit keine echten Zahlen vermischt werden. Für den echten Start später die richtige Saison aktiv schalten.
- [ ] Konten anlegen: 1× Admin, 2× Verkauf (eines davon als Kassengerät), 2× Fahrer
- [ ] App auf mindestens einem **Android**- und einem **iPhone** installieren (Startbildschirm)
- [ ] SumUp-Key in der Saison eintragen (falls Kartenzahlung getestet wird)

Durchlauf (etwa 30 Minuten, 3–4 Personen):
- [ ] Verkauf: 5 Lieferungen und 2 Mitnahmen erfassen, je eine mit Stammkunde, Straßensuche und Online-Bestellung
- [ ] Bar: Wechselgeld stimmt. Karte: SumUp öffnet sich mit richtigem Betrag und springt zurück
- [ ] **Offline:** ein Verkaufsgerät in den Flugmodus, 10 Lieferungen erfassen, Flugmodus aus → alle 10 sind auf allen Geräten, keine Baumnummer doppelt
- [ ] Fahrer: Bäume verladen (Mehrfachauswahl), Karte prüfen, Navigation öffnen, zustellen
- [ ] Zwei Fahrer verladen gleichzeitig denselben Baum → nur einer bekommt ihn, der andere sieht einen Hinweis
- [ ] Admin: Übersicht, Zahlen, Bestand, CSV-Export öffnen
- [ ] Datensicherung: im Dashboard ein Backup erstellen und (auf einer Kopie) wiederherstellen

Danach: Testsaison löschen oder inaktiv lassen.

## 4. Umstieg

Empfehlung: **zum Saisonstart**, nicht mitten im Verkauf.

1. Kurz vor Saisonstart Stammkunden und Straßen frisch importieren (Schritt 2, ohne `--verkaeufe`).
2. Neue Saison anlegen und aktiv schalten: Startbestand, höchste Baumnummer, Preise.
3. Alle Geräte: App installieren, anmelden, Rolle wählen. Dazu die [Kurzanleitung](06-kurzanleitung.md) ausdrucken.
4. Die AppSheet-App noch eine Saison lang **unverändert** als Rückfallebene lassen und erst danach abschalten.
