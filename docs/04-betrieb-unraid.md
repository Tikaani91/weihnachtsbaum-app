# 04 – Betrieb auf Unraid

## 1. Container starten

**Variante A – Docker Compose Manager (empfohlen)**

1. In Unraid unter *Apps* das Plugin **Docker Compose Manager** installieren.
2. Das Repository auf den Server holen, zum Beispiel per Unraid-Terminal:
   ```bash
   mkdir -p /mnt/user/appdata/weihnachtsbaum && cd /mnt/user/appdata/weihnachtsbaum
   git clone https://github.com/Tikaani91/weihnachtsbaum-app.git src
   ```
   Das Repo ist privat. `git clone` fragt deshalb nach Benutzername und **Personal Access Token** (GitHub → Settings → Developer settings → Fine-grained token, nur Leserechte auf dieses Repo).
3. *Docker → Compose → Add New Stack*, als Pfad `/mnt/user/appdata/weihnachtsbaum/src` angeben, dann **Compose Up**.
4. Der erste Build dauert einige Minuten, weil dabei auch die App gebaut wird. Danach gilt:
   - die **App**: `http://<unraid-ip>:8090/`
   - das **Admin-Dashboard**: `http://<unraid-ip>:8090/_/`

   Auf dem Handy lässt sich die App erst über die HTTPS-Adresse installieren (Abschnitt 3): Android/Chrome „Zum Startbildschirm hinzufügen“, iPhone/Safari „Teilen → Zum Home-Bildschirm“.

**Variante B – Kommandozeile**

```bash
cd /mnt/user/appdata/weihnachtsbaum/src
docker compose up -d --build
```

**Update:** `git pull`, danach in Compose Manager *Compose Up* bzw. `docker compose up -d --build`.
Neue Datenbank-Änderungen (Migrationen) laufen beim Start automatisch.

## 2. Ersteinrichtung

1. `http://<unraid-ip>:8090/_/` öffnen. Beim ersten Aufruf zeigt PocketBase einen Link zum Anlegen des **Superusers**. Der Link steht im Container-Log (*Docker → weihnachtsbaum → Logs*).
   Alternativ geht es per Terminal:
   ```bash
   docker exec -it weihnachtsbaum /pb/pocketbase superuser upsert DEINE@MAIL STARKES-PASSWORT --dir=/pb_data
   ```
2. Im Dashboard unter **fahrer** die Fahrer anlegen (Name, aktiv).
3. Unter **users** die Benutzer anlegen: E-Mail/Passwort, `rolle` (verkauf / fahrer / admin), bei Fahrern `fahrer` verknüpfen, beim Kassen-Gerät `kassengeraet` anhaken.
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
