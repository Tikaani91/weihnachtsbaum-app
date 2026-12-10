# 04 – Betrieb auf Unraid

## 1. Container starten

So ist es auf dem Server „Tower“ (192.168.0.160) eingerichtet:

| Was | Wo |
|---|---|
| Code | `/mnt/user/appdata/weihnachtsbaum/src` |
| Daten (Datenbank, Backups) | `/mnt/user/appdata/weihnachtsbaum/pb_data` |
| Compose-Stack | *Docker → Compose → weihnachtsbaum* (External folder = Code-Ordner) |
| Image | `weihnachtsbaum-app:latest`, lokal gebaut |

Das Unraid-Docker hat kein **buildx**, das `docker compose build` voraussetzt. Deshalb wird das Image mit dem klassischen Builder gebaut, und Compose startet es nur (`pull_policy: never`).

**Code auf den Server bringen** (ohne GitHub-Zugang auf dem Server), am PC im Repo-Ordner:

```powershell
git archive --format=tar.gz -o weihnachtsbaum-app.tar.gz HEAD
Copy-Item weihnachtsbaum-app.tar.gz \\192.168.0.160\nas_robin\
```

**Bauen und (neu) starten**, im Unraid-Terminal (Symbol `>_` oben rechts):

```bash
tar -xzf /mnt/user/nas_robin/weihnachtsbaum-app.tar.gz -C /mnt/user/appdata/weihnachtsbaum/src
bash /mnt/user/appdata/weihnachtsbaum/src/tools/unraid/aktualisieren.sh
rm /mnt/user/nas_robin/weihnachtsbaum-app.tar.gz
```

Das Skript baut das Image (2–3 Minuten), startet den Container neu und prüft, ob er antwortet. Die Daten bleiben erhalten, neue Datenbank-Änderungen (Migrationen) laufen beim Start automatisch.

Danach gilt:
- die **App**: `http://192.168.0.160:8090/`
- das **Admin-Dashboard**: `http://192.168.0.160:8090/_/`

Auf dem Handy lässt sich die App erst über eine HTTPS-Adresse installieren (Abschnitt 3): Android/Chrome „Zum Startbildschirm hinzufügen“, iPhone/Safari „Teilen → Zum Home-Bildschirm“.

## 2. Ersteinrichtung

1. `http://<unraid-ip>:8090/_/` öffnen. Beim ersten Aufruf zeigt PocketBase einen Link zum Anlegen des **Superusers**. Der Link steht im Container-Log (*Docker → weihnachtsbaum → Logs*).
   Alternativ geht es per Terminal:
   ```bash
   docker exec -it weihnachtsbaum /pb/pocketbase superuser upsert DEINE@MAIL STARKES-PASSWORT --dir=/pb_data
   ```
2. **Ersten Admin festlegen:** In der App auf „Jetzt registrieren“ tippen und ein eigenes Konto anlegen. Dann im Dashboard unter **users** dieses Konto öffnen, `rolle` = **admin** setzen und `freigegeben` anhaken.
3. **Alle anderen** registrieren sich selbst in der App. Der Admin gibt sie in der App frei: *Übersicht → 👥 Konten → „✓ als Verkauf“ / „✓ als Fahrer“*. Dort lässt sich auch das Kassengerät festlegen oder ein Konto sperren.
   Fahrer tragen ihren Namen selbst ein: *Einstellungen → „Dein Name fehlt in der Liste?“*.
4. Unter **saisons** die Saison prüfen: Startbestand, Baumnummer-Obergrenze, Preisgrenzen, PLZ/Ort.
   Für Kartenzahlung den **SumUp-Affiliate-Key** in `sumup_affiliate_key` eintragen. Den Key legt der Inhaber des SumUp-Händlerkontos im SumUp-Entwicklerbereich an (Stichwort „Affiliate Key“); als App-Kennung die Adresse der App angeben, z. B. `baum.deine-domain.de`.
5. *Settings → Backups*: **automatisches Backup** täglich einschalten, z. B. mit Cron `0 3 * * *`, 7 Backups behalten.

## 3. Zugang von unterwegs (für Fahrer)

Die Handys der Fahrer brauchen den Server über das Internet per **HTTPS**. PWAs und die Standortfreigabe funktionieren nur mit HTTPS.

**Cloudflare Tunnel (empfohlen, keine Portfreigabe nötig)**

1. Eigene Domain bei Cloudflare verwalten lassen (kostenloses Konto).
2. In Unraid den Container **cloudflared** installieren (Community Apps) und im Cloudflare-Dashboard unter *Zero Trust → Networks → Tunnels* einen Tunnel anlegen.
3. Den Public Hostname `baum.deine-domain.de` auf den Dienst `http://<unraid-ip>:8090` zeigen lassen.

**Alternative:** einen vorhandenen Reverse Proxy (Nginx Proxy Manager / SWAG) mit Let's Encrypt nutzen und Port 443 am Router freigeben.

Sicherheitshinweise:
- Das Admin-Dashboard (`/_/`) ist mit dem Superuser-Passwort geschützt. Nimm ein langes Passwort.
- Bei Cloudflare lässt sich `/_/` zusätzlich per *Access-Policy* auf die eigene E-Mail einschränken.

## 4. Datensicherung

- Die Daten liegen in `/mnt/user/appdata/weihnachtsbaum/pb_data`, die Backups in `pb_data/backups`.
- Die vorhandene Unraid-Sicherung (z. B. Plugin *Appdata Backup*) sichert den Ordner mit.
- Wiederherstellen: im Dashboard unter *Settings → Backups → Restore*.

## 5. Karte und Kartenpositionen

- Die Karte nutzt **OpenStreetMap**. Angesehene Kartenausschnitte merkt sich die App, damit sie auch bei schlechtem Netz lädt.
- Lieferadressen wandelt der Server einmal pro Minute in Kartenpositionen um. Dafür nutzt er den kostenlosen Dienst **Nominatim** (OpenStreetMap).
  Übertragen wird **nur die Adresse**, kein Name, keine E-Mail. Findet Nominatim die Hausnummer nicht, wird die Straße verwendet.
- **Datenschutz:** Wer keine Adressen an Nominatim senden möchte, setzt im Container die Umgebungsvariable `WB_GEOKODIERUNG=aus`. Dann erscheinen nur Bäume auf der Karte, deren Straße im Straßenverzeichnis Koordinaten hat.
- Empfohlen von Nominatim: einen Kontakt angeben, z. B. `WB_GEO_KONTAKT=baum.deine-domain.de`. Ein eigener Nominatim-Server geht über `WB_NOMINATIM_URL`.

In `docker-compose.yml` unter `environment:` eintragen, zum Beispiel:

```yaml
    environment:
      - TZ=Europe/Berlin
      - WB_GEO_KONTAKT=baum.deine-domain.de
```
