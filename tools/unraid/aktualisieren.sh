#!/bin/bash
# Baut das Image der Weihnachtsbaum-App auf Unraid und startet den Container (neu).
# Aufruf im Unraid-Terminal:  bash /mnt/user/appdata/weihnachtsbaum/src/tools/unraid/aktualisieren.sh
#
# Der klassische Docker-Builder wird benutzt (DOCKER_BUILDKIT=0), weil Unraid kein buildx mitbringt.
# Die Daten in /mnt/user/appdata/weihnachtsbaum/pb_data bleiben dabei erhalten.
set -euo pipefail

QUELLE="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$QUELLE"

echo "== Baue Image aus $QUELLE"
DOCKER_BUILDKIT=0 docker build -f backend/Dockerfile -t weihnachtsbaum-app:latest .

echo "== Starte Container neu"
docker compose -p weihnachtsbaum -f "$QUELLE/docker-compose.yml" up -d --force-recreate

echo "== Prüfe Erreichbarkeit"
for i in $(seq 1 30); do
  if wget -qO- http://127.0.0.1:8090/api/wb/status >/dev/null 2>&1; then
    echo "OK: http://$(hostname -i 2>/dev/null | awk '{print $1}'):8090/"
    docker image prune -f >/dev/null || true
    exit 0
  fi
  sleep 1
done
echo "Server antwortet nicht – Logs: docker logs weihnachtsbaum" >&2
exit 1
