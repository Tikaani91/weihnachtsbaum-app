# Import aus dem Google Sheet

Übernimmt die CSV-Exporte der Blätter aus dem bisherigen Google Sheet in die neue App.
Ausführliche Anleitung: [docs/05-umstieg-und-probelauf.md](../../docs/05-umstieg-und-probelauf.md).

```powershell
$env:PB_SU_EMAIL = "admin@…"; $env:PB_SU_PASS = "…"
node tools/import/import.mjs --url https://baum.deine-domain.de --stammkunden stammkunden.csv --strassen strassen.csv --probe
```

- `--probe` schreibt nichts, sondern berichtet nur.
- Mehrfaches Ausführen legt nichts doppelt an.
- `beispiel/` enthält **erfundene** Daten für die automatischen Tests (`node --test tools/import/test`).
