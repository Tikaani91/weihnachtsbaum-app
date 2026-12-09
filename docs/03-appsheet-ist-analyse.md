# 03 – Ist-Analyse der AppSheet-App

Quelle: AppSheet-Dokumentation der App **Weihnachsbaumverkauf_App_2.0** (Version 1.000074), erzeugt am 09.12.2026, nur lesend ausgewertet.
Die Produktiv-App wurde dabei **nicht verändert**.

> Hinweis: Passwörter und personenbezogene E-Mail-Adressen, die in Formeln der App stehen, sind hier bewusst **nicht** übernommen.

## Kennzahlen

| Bereich | Anzahl |
|---|---|
| Tabellen | 6 (davon 1 Geräteeinstellungen) |
| Spalten | 67 |
| Slices (gefilterte Sichten) | 6 |
| Views | 33 (davon 14 selbst angelegt, der Rest System-Detail/Form-Views) |
| Formatregeln | 5 |
| Actions | 25 |
| Automationen / Bots / Workflows | **keine** |
| Datenquelle | Google Sheet `Datenaufnahme.gsheet` (mehrere Arbeitsblätter) |

## Tabellen

| AppSheet-Tabelle | Blatt | Rechte | Zweck |
|---|---|---|---|
| `Datenaufnahme` | Datenaufnahme | Admin: alles · sonst: anlegen + ändern | **Kerntabelle**: ein Datensatz je verkauftem Baum |
| `Formularantworten 1` | Formularantworten 1 | nur lesen | Online-Lieferbestellungen aus einem Google-Formular |
| `StraßendatenWerdohl` | StraßendatenWerdohl | nur lesen | Straßenverzeichnis Werdohl (Straße, Stadt-Stadtteil, Stadtteil) |
| `Stammkunden_Daten` | Stammkunden_Daten | anlegen + ändern | Stammkunden mit Adresse, E-Mail und Abstellnotiz |
| `Bestand` | Bestand | nur ändern | eine Zeile: Startbestand und berechnete Zähler |
| `_Per User Settings` | (geräteintern) | nur ändern | Einstellungen je Nutzer/Gerät |

## Tabelle `Datenaufnahme` (Kern)

| Spalte | Typ | Logik |
|---|---|---|
| Unique ID | Text, Schlüssel | `UNIQUEID()` |
| Baum Nummer | Zahl 1–270 | nur bei Lieferung sichtbar + Pflicht; Startwert `MAX(Baum Nummer)+1`; wird zurückgesetzt, wenn „Lieferung“ umgeschaltet wird. **Keine Eindeutigkeitsprüfung.** |
| Name („Nachname (Kunde)“) | Name | nur bei Lieferung, Pflicht; Vorschläge aus `Stammkunden_Daten[Anzeige_Name_Adresse]` |
| Preis | Preis € 1–100, Schritt 1 | sichtbar bei Mitnahme oder bei Lieferung mit Adresse |
| Lieferung | Ja/Nein („JA“/„NEIN“) | steuert fast alle Sichtbarkeiten |
| Straße, Hausnummer, Stadt | Adresse (Geocoding) | Pflicht bei Lieferung. Startwert: 1. Adresse des Stammkunden, 2. Adresse aus Formularimport, 3. `Straßen-Suche + " " + Hausnummer + ", 58791 Werdohl"` |
| Notiz („Notiz (Abstellplatz)“) | Auswahl: Haustür, Carport, Garage, Garten, freie Eingabe | Startwert aus Stammkunde |
| Status (neu, verladen, geliefert) | Auswahl | Startwert: Mitnahme → `geliefert`, Lieferung → `neu`. Änderbar nur Rolle Fahrer oder Admin |
| Fahrer | Mehrfachauswahl (Vornamen, freie Eingabe) | sichtbar ab gespeicherter Zeile; änderbar nur Rolle Fahrer |
| Zeitpunkt neu | Datum/Zeit, schreibgeschützt | `NOW()` |
| Zeitpunkt verladen / geliefert | Datum/Zeit | per Action gesetzt |
| E-Mailadresse (Kunde) („E-Mail Adresse für Lieferbestätigung“) | E-Mail | Startwert aus Stammkunde oder Formularimport |
| Status geliefert E-Mail | Ja/Nein, versteckt | Startwert FALSE. **Wird nirgends verwendet** (vermutlich für eine nie umgesetzte Lieferbestätigung) |
| Tourreihenfolge | Zahl | sichtbar für Fahrer bei Status „verladen“; per Action vergeben |
| Formular Import („Dateneingabe vom Kunden“) | Verweis → Formularantworten 1 | versteckt; Gültigkeit: jede Online-Bestellung nur einmal verwendbar |
| Straßen-Suche | Auswahl aus Straßenverzeichnis | nur bei neuer Lieferung ohne Adresse/Import |
| Hausnummer | Text, max. 5 Zeichen | nach Straßenauswahl |
| Bezahlart | Bar / Karte (Buttons) | sichtbar nur, wenn das Gerät SumUp hat; sonst Startwert „Bar“ |
| Bezahlstatus | Auswahl „bezahlt“ | Pflicht bei Barzahlung |
| Geld erhalten | Preis €, Schritt 5 | Startwert: Preis auf volle 10 € aufgerundet |
| Rueckgeld_Anzeige („Wechselgeld“) | virtuell | `Geld erhalten − Preis` |
| Adresstext | Tabellenformel | Teil der Adresse vor dem ersten Komma (Straße + Hausnummer) |
| Anzeige_Name_Notiz | virtuell, Label | `Name (Notiz)` |
| Gesamt_Nr | virtuell | `_RowNumber − 1` (laufende Verkaufsnummer) |

## Weitere Tabellen

**Stammkunden_Daten:** Kunden_ID, Name, Straße/Hausnummer/Stadt (Adresse), E-Mail, Notiz. Schlüssel aus Name + Adresse. Anzeige: `Name - Straße Hausnummer`.

**Formularantworten 1:** Zeitstempel (Schlüssel), Dein Name, Lieferadresse, E-Mail.

**Bestand (Formeln im Sheet):** ID, Startbestand (manuell), Verkauft gesamt = Anzahl Datensätze, Noch auf Lager = Start − verkauft, Davon Lieferung = Anzahl Lieferung=TRUE, Mitnahme = Anzahl Lieferung=FALSE.

**Geräteeinstellungen (`_Per User Settings`):**

| Einstellung | Bedeutung |
|---|---|
| Dein Name (Fahrer) | Auswahl aus 5 Vornamen + frei; Pflicht bei Rolle Fahrer |
| Rolle | `Verkauf` (Standard) oder `Fahrer` |
| Admin Passwort | Freitext; zwei fest im Code hinterlegte Werte schalten Admin-Funktionen frei |
| SumUp installiert? | Ja/Nein, blendet Kartenzahlung ein |

Für **ein bestimmtes Google-Konto** (Kasse/Gast) sind Name, Rolle und Passwort ausgeblendet. Das Konto arbeitet also immer als „Verkauf“.

## Slices (gefilterte Sichten)

| Slice | Filter |
|---|---|
| Bäume neu | Status = neu |
| Meine Route | eigener Fahrername in „Fahrer“ **und** Status = verladen |
| Bäume Unterwegs | Status = verladen |
| Ausgeliefert | Status = geliefert **und** Lieferung |
| Statistik_Verladen | Status = verladen |
| Bäume ohne Lieferung | Lieferung = FALSE |

## Views (Menü)

| View | Typ | Datenbasis | Sichtbar für |
|---|---|---|---|
| Bäume „neu“ | Karte | Bäume neu | alle (Startansicht) |
| Bäume „neu“ (Liste) | Tabelle: Nr., Adresse, Name, Notiz, E-Mail, Preis; neueste zuerst | Bäume neu | Rolle Verkauf |
| Meine Fahrt | Karte | Meine Route | Rolle Fahrer |
| Meine Fahrt (Liste) | Tabelle: Nr., Adresse, Adresstext, Name, Notiz, Tourreihenfolge; **absteigend nach Tourreihenfolge** | Meine Route | Rolle Fahrer |
| Übersicht | Tabelle aller Verkäufe | Datenaufnahme | Admin |
| Ausgeliefert | Tabelle, nach Nr. | Ausgeliefert | Admin |
| Übersicht (Karte) | Karte aller Adressen | Datenaufnahme | Admin (nur Hauptpasswort) |
| Bäume unterwegs | Karte | Bäume Unterwegs | Admin |
| Bestand | gestapeltes Säulendiagramm: auf Lager / verkauft | Bestand | alle |
| Beladung Fahrzeuge | Histogramm nach Fahrer | Datenaufnahme | Admin (Hauptpasswort) |
| Status | Histogramm nach Status | Datenaufnahme | Admin (Hauptpasswort) |
| Lieferung (ja, nein) | Histogramm | Datenaufnahme | Admin (Hauptpasswort) |
| Fahrerwertung | horizontales Histogramm nach Fahrer | Datenaufnahme | Admin (Hauptpasswort) |
| Settings | Formular | Geräteeinstellungen | über Menü |

Eingabeformular (Reihenfolge der Felder): Lieferung → Baum Nummer → Name → Straßen-Suche → Hausnummer → Adresse → Notiz → (E-Mail) → Preis → Bezahlart → Geld erhalten → Wechselgeld → Bezahlstatus → Status.

## Actions (fachlich relevant)

| Action | Wirkung | Bedingung |
|---|---|---|
| **verladen** (Sammelaktion aus 2 Schritten, mit Bestätigung, auch als Mehrfachauswahl) | 1) Fahrer = eigener Name, Status = verladen, Zeitpunkt verladen = jetzt · 2) Tourreihenfolge = höchste eigene Tourreihenfolge (verladen) + 1 | Rolle Fahrer und Status neu |
| **Zugestellt** (Bestätigung, auch als Mehrfachauswahl) | Status = geliefert, Zeitpunkt geliefert = jetzt, Tourreihenfolge = 0 | Rolle Fahrer und Status verladen |
| **Status zurück auf „neu“** (Bestätigung, auch als Mehrfachauswahl) | Status = neu, Fahrer, Zeitpunkt verladen und Zeitpunkt geliefert leeren | Status verladen |
| **mit SumUp bezahlen** | öffnet `sumupmerchant://pay/1.0?total=…&currency=EUR&title=Baumverkauf-<ID>&receipt-email=…&affiliate-key=…&callback=appsheet://` | Bezahlart Karte |
| Status geliefert falls Lieferung NEIN | Status = geliefert | nicht angezeigt, intern |
| Karte anzeigen (Adresse) | springt zur Kartenansicht | Adresse vorhanden |
| E-Mail schreiben (Kunde) | mailto | praktisch deaktiviert (Bedingung trifft nie zu) |
| Löschen | löschen, mit Bestätigung | nur Admin (über Tabellenrechte) |
| Hinzufügen / Bearbeiten | Standard | – |
| Chart Data … | Tabelle hinter Diagramm öffnen | – |

## Formatregeln

- Adresse/Kartenmarker: **rot** = neu, **orange** = verladen (LKW-Icon), **grün** = geliefert (Haken-Icon)
- Baum Nummer: 1,5-fache Schrift, fett, Baum-Icon
- Anzeige_Name_Notiz: 1,2-fache Schrift

## Auffälligkeiten (für den Nachbau relevant)

1. **Admin-Passwörter stehen im Klartext in Formeln.** Jeder mit Editor-Zugang sieht sie, Rechte sind nur clientseitig geprüft.
2. **Baum Nummer = MAX+1 ohne Eindeutigkeitsprüfung.** Wenn zwei Geräte gleichzeitig oder offline erfassen, entstehen doppelte Nummern.
3. Obergrenze **270** fest im Code, Ort **58791 Werdohl** fest im Code.
4. Fahrerliste ist doppelt gepflegt (Einstellungen: 5 Namen, Spalte Fahrer: 4 Namen).
5. `Status geliefert E-Mail` existiert, aber es gibt **keine** Automation. Lieferbestätigungen werden also nicht verschickt.
6. Tourreihenfolge wird **absteigend** angezeigt: Was zuletzt verladen wurde (liegt oben im Auto), steht oben.
7. Bestandszähler sind Sheet-Formeln über Zeilen 2–999.
8. Der SumUp-Affiliate-Key ist auf AppSheet zugeschnitten. Eine neue App braucht einen eigenen Key aus dem SumUp-Entwicklerportal.
9. „Formular Import“ ist versteckt. Die Verknüpfung zu Online-Bestellungen wird derzeit offenbar kaum direkt im Formular genutzt.
10. Es gibt eine ältere App **„Weihnachsbaumverkauf_App“** (Stand 03.11.2026). Analysiert wurde nur die 2.0.
