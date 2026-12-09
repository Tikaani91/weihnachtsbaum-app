# 01 – Lastenheft „Weihnachtsbaum-App“

| | |
|---|---|
| Version | 0.1 (Entwurf) |
| Stand | 09.12.2026 |
| Grundlage | Ist-Analyse der AppSheet-App 2.0, siehe [03-appsheet-ist-analyse.md](03-appsheet-ist-analyse.md) |

## 1. Ausgangslage

Der Weihnachtsbaumverkauf läuft heute mit einer AppSheet-App, deren Daten in einem Google Sheet liegen. Die App deckt drei Abläufe ab:

1. **Verkauf am Stand:** Baum erfassen, Mitnahme oder Lieferung, bar oder per SumUp-Karte bezahlen, Wechselgeld berechnen.
2. **Auslieferung:** Fahrer verladen Bäume, bekommen ihre eigene Tour auf Karte und Liste und melden „zugestellt“.
3. **Steuerung (Admin):** Übersicht, Karten, Bestand und Statistiken.

## 2. Ziele

- **Z1** – Funktionsgleicher Nachbau der heutigen App (Stand 2.0), ohne Google als Datenquelle.
- **Z2** – Läuft auf **Android und iOS**, möglichst ohne App-Store-Pflicht.
- **Z3** – Daten in einer **eigenen Datenbank** (lokal auf dem Gerät und auf einem eigenen Server/Rechner), nicht bei Google.
- **Z4** – **Offline-fähig:** Verkauf und Auslieferung funktionieren bei schlechtem Netz weiter und gleichen später ab.
- **Z5** – Quellcode und Doku liegen in **GitHub**.
- **Z6** – Die bestehende AppSheet-App bleibt bis zur Abnahme **unverändert in Betrieb**.

**Nicht-Ziele (Version 1):** neue Fachfunktionen über den Ist-Stand hinaus (sie kommen ins Backlog, Kapitel 9) und ein App-Store-Vertrieb.

## 3. Rollen

| Rolle | Wer | Rechte |
|---|---|---|
| **Verkauf** | Standpersonal, Kassen-Gerät | Bäume erfassen und bearbeiten, Liste „neu“, Bestand ansehen, Stammkunden pflegen |
| **Fahrer** | Auslieferer (namentlich) | zusätzlich: Bäume verladen, eigene Tour, zustellen, Status zurücksetzen, Tourreihenfolge ändern |
| **Admin** | Organisation | zusätzlich: alle Übersichten, Karten, Statistiken, Datensätze löschen, Stammdaten pflegen (Fahrer, Startbestand, Preise …) |
| **Kassen-Gerät** | festes Gerät/Konto | immer Rolle „Verkauf“, Einstellungen gesperrt |

Anforderung **R1**: Rollen und Rechte werden **serverseitig** geprüft, nicht nur in der Oberfläche.
Anforderung **R2**: Es gibt keine Passwörter im Quellcode. Admin-Zugang erfolgt per eigenem Login oder PIN, der im Backend verwaltet wird.

## 4. Datenmodell (fachlich)

| Objekt | Inhalt |
|---|---|
| **Verkauf** (heute „Datenaufnahme“) | ID, laufende Nr., Baumnummer (nur Lieferung), Kunde/Name, Lieferung ja/nein, Adresse inkl. Koordinaten, Abstellnotiz, E-Mail, Preis, Bezahlart, erhaltener Betrag, Wechselgeld (berechnet), Bezahlstatus, Status, Fahrer, Zeitpunkte neu/verladen/geliefert, Tourreihenfolge, Verweis Online-Bestellung, Saison |
| **Stammkunde** | Name, Adresse, E-Mail, Abstellnotiz |
| **Straße** | Straßenname, Stadtteil, PLZ, Ort, Koordinate (Mittelpunkt) |
| **Online-Bestellung** | Zeitstempel, Name, Lieferadresse, E-Mail, verknüpfter Verkauf (höchstens einer) |
| **Bestand** | Saison, Startbestand; verkauft, auf Lager, Lieferung, Mitnahme werden berechnet |
| **Fahrer** | Name, aktiv ja/nein (eine gemeinsame Liste) |
| **Geräteeinstellungen** | Rolle, Fahrername, SumUp vorhanden, Admin entsperrt |

Anforderung **D1**: Jede Saison ist getrennt auswertbar (Feld *Saison*), alte Jahre bleiben erhalten.

## 5. Funktionale Anforderungen

### 5.1 Verkauf erfassen (F-VK)

| ID | Anforderung |
|---|---|
| F-VK-01 | Neuer Verkauf mit der ersten Frage **„Lieferung? JA/NEIN“**. |
| F-VK-02 | **Mitnahme:** nur Preis und Bezahlung. Der Status wird automatisch „geliefert“. |
| F-VK-03 | **Lieferung:** Die Baumnummer wird automatisch vorgeschlagen (nächste freie Nummer), ist änderbar, liegt im Bereich 1 bis zur konfigurierbaren Obergrenze (heute 270) und muss **eindeutig je Saison** sein. |
| F-VK-04 | Name mit **Vorschlagsliste aus Stammkunden** („Name – Straße Nr.“). Bei Auswahl werden Adresse, Notiz und E-Mail übernommen. |
| F-VK-05 | Ohne Stammkunde: **Straße aus dem Straßenverzeichnis** wählen (Suche beim Tippen) und Hausnummer (max. 5 Zeichen) eingeben. Die Adresse wird als „Straße Nr, PLZ Ort“ gebildet; PLZ und Ort sind konfigurierbar. |
| F-VK-06 | Alternativ eine **Online-Bestellung** übernehmen: Name, Adresse und E-Mail werden gefüllt. Jede Bestellung ist nur einmal verwendbar. |
| F-VK-07 | Die Adresse bleibt frei editierbar und wird für die Karte **geokodiert**. |
| F-VK-08 | Abstellnotiz: Auswahl Haustür / Carport / Garage / Garten oder Freitext. |
| F-VK-09 | Preis 1–100 € in 1-€-Schritten (Grenzen konfigurierbar). |
| F-VK-10 | Bezahlart Bar/Karte erscheint nur, wenn auf dem Gerät „SumUp vorhanden“ aktiv ist; sonst gilt automatisch Bar. |
| F-VK-11 | **Bar:** „Geld erhalten“ ist mit dem auf 10 € aufgerundeten Preis vorbelegt (5-€-Schritte). Das **Wechselgeld** wird angezeigt. „bezahlt“ ist Pflicht. |
| F-VK-12 | **Karte:** Button **„mit SumUp bezahlen“** öffnet die SumUp-App mit Betrag, Titel „Baumverkauf-<ID>“ und Beleg-E-Mail. Nach der Zahlung kehrt der Nutzer in die App zurück. |
| F-VK-13 | Felder erscheinen schrittweise in der heutigen Reihenfolge, Pflichtfelder werden geprüft. |
| F-VK-14 | Der Zeitpunkt „neu“ wird automatisch gesetzt. |

### 5.2 Auslieferung (F-FA)

| ID | Anforderung |
|---|---|
| F-FA-01 | Ansicht **„Bäume neu“** als Karte und Liste (neueste zuerst). Die Liste zeigt Nr., Adresse, Name, Notiz, E-Mail und Preis. |
| F-FA-02 | Aktion **„verladen“** für einen oder mehrere Bäume (Mehrfachauswahl, mit Bestätigung). Sie setzt Fahrer = eigener Name, Status verladen und Zeitpunkt. Die **Tourreihenfolge** wird fortlaufend je Fahrer vergeben. |
| F-FA-03 | Ansicht **„Meine Fahrt“** als Karte und Liste. Sie zeigt nur eigene, verladene Bäume, absteigend nach Tourreihenfolge (zuletzt verladen = oben). |
| F-FA-04 | Die Tourreihenfolge kann manuell geändert werden. |
| F-FA-05 | Aktion **„Zugestellt“** für einen oder mehrere Bäume (mit Bestätigung). Sie setzt Status geliefert und Zeitpunkt, die Tourreihenfolge wird 0. |
| F-FA-06 | Aktion **„zurück auf neu“** mit Bestätigung. Sie leert Fahrer und Zeitpunkte. |
| F-FA-07 | Adresse antippen öffnet die **Navigation** (Google Maps / Apple Maps). |
| F-FA-08 | Kartenmarker: **rot** = neu, **orange** = verladen, **grün** = geliefert. Die Baumnummer steht groß und fett. |
| F-FA-09 | Statuswechsel sind nur in der Folge neu → verladen → geliefert erlaubt, plus Rücksetzen. |

### 5.3 Admin und Auswertung (F-AD)

| ID | Anforderung |
|---|---|
| F-AD-01 | **Übersicht** aller Verkäufe als Tabelle mit Suche und Sortierung. |
| F-AD-02 | Liste **Ausgeliefert** (Lieferungen mit Status geliefert). |
| F-AD-03 | **Karten:** alle Adressen und „Bäume unterwegs“. |
| F-AD-04 | **Bestand:** Startbestand pflegen. Verkauft, auf Lager, Lieferung und Mitnahme als Zahlen und Diagramm. |
| F-AD-05 | **Diagramme:** Beladung je Fahrer, Verteilung nach Status, Lieferung ja/nein, Fahrerwertung (gelieferte Bäume je Fahrer). |
| F-AD-06 | Datensätze löschen (nur Admin, mit Bestätigung). |
| F-AD-07 | Stammdaten pflegen: Fahrerliste, Straßenverzeichnis, Startbestand, Baumnummer-Obergrenze, Preisgrenzen, PLZ/Ort. |
| F-AD-08 | **Export** als CSV/Excel (Verkäufe, Stammkunden) und **Import** (Stammkunden, Straßen, Online-Bestellungen). |

### 5.4 Stammkunden (F-SK)

| ID | Anforderung |
|---|---|
| F-SK-01 | Stammkunden anlegen, bearbeiten, suchen. |
| F-SK-02 | E-Mail antippen öffnet das Mailprogramm, Adresse antippen öffnet die Karte. |

### 5.5 Geräteeinstellungen (F-EI)

| ID | Anforderung |
|---|---|
| F-EI-01 | Rolle (Verkauf/Fahrer), Fahrername (Pflicht bei Fahrer), „SumUp vorhanden“, Admin-Entsperrung. |
| F-EI-02 | Einstellungen bleiben auf dem Gerät gespeichert. |
| F-EI-03 | Ein Gerät kann als **Kassen-Gerät** gesperrt werden (feste Rolle Verkauf). |

## 6. Nicht-funktionale Anforderungen

| ID | Anforderung |
|---|---|
| NF-01 | Plattformen: aktuelle Android- (ab 10) und iOS/iPadOS-Geräte (ab 16), Smartphone und Tablet. Bedienung im Browser am PC für Admin-Aufgaben. |
| NF-02 | **Offline-first:** Alle Erfassungen und Statusänderungen funktionieren offline und werden automatisch abgeglichen. Der Sync-Status ist sichtbar. |
| NF-03 | Mehrbenutzer: 5–10 Geräte gleichzeitig. Änderungen erscheinen bei Netz innerhalb von ~10 s auf den anderen Geräten. |
| NF-04 | Datenmenge: etwa 300–1.000 Verkäufe je Saison, mehrere Saisons. |
| NF-05 | **Unabhängig von Google:** keine Google-Konten, kein Google Sheet, kein Google-Kartendienst als Pflicht. Karten über OpenStreetMap. |
| NF-06 | **Datenschutz (DSGVO):** Kundendaten liegen auf eigener Infrastruktur, Zugriff nur mit Anmeldung, Transport verschlüsselt (HTTPS), Löschkonzept nach Saisonende. |
| NF-07 | Datensicherung: automatisches tägliches Backup der Datenbank und manueller Export. |
| NF-08 | Sprache Deutsch, Euro-Beträge im deutschen Format. |
| NF-09 | Große Bedienelemente, auch mit kalten Fingern oder Handschuhen bedienbar; gut lesbar im Freien. |
| NF-10 | Quellcode in GitHub, Installation und Betrieb in einer README beschrieben. |

## 7. Migration

- **M1** – Übernahme aus dem Google Sheet per CSV-Export: Stammkunden, Straßenverzeichnis, Online-Bestellungen und auf Wunsch die bisherigen Verkäufe als Vorsaison.
- **M2** – Parallelbetrieb ohne Eingriff in die AppSheet-App. Die neue App wird mit **Kopien** der Daten getestet.
- **M3** – Umstieg zu einem festgelegten Zeitpunkt, sinnvollerweise **zur nächsten Saison** und nicht mitten im laufenden Verkauf.

## 8. Abnahmekriterien

1. Alle Anforderungen F-VK, F-FA, F-AD, F-SK und F-EI sind in einem Probelauf mit mindestens 3 Geräten (Android und iOS) erfüllt.
2. Ein Offline-Test besteht: Ein Gerät erfasst 10 Verkäufe offline, nach dem Wiederverbinden sind alle korrekt und ohne doppelte Baumnummern auf allen Geräten.
3. Die SumUp-Zahlung funktioniert auf mindestens einem Android- und einem iOS-Gerät.
4. Export und Backup sind wiederherstellbar.

## 9. Backlog – Verbesserungen (nach Version 1)

Gesammelt aus der Analyse. Deine eigenen Ideen kommen hier dazu.

- Automatische **Lieferbestätigung per E-Mail** (das Feld existiert schon, wird aber nicht genutzt)
- **Online-Bestellformular** direkt in der neuen App statt Google-Formular
- **Tourenoptimierung** (Reihenfolge nach Weg vorschlagen)
- Tagesabschluss/Kassenbericht (Bar/Karte, Summen)
- Fotos (z. B. Abstellort als Liefernachweis)
- Mehrere Verkaufsstände oder Orte
- Baumarten und Preisstaffeln als Auswahl
