<script lang="ts">
  // Stammdaten (F-AD-07, -08, F-SK): Saison, Fahrer, Stammkunden, Straßen, Export.
  import { liveQuery } from "dexie";
  import { db, type Basis, type Saison } from "../../lib/db";
  import { aktiveSaison, alleVerkaeufe, fahrerListe, stammkundenListe, strassenAnzahl } from "../../lib/daten";
  import { aendern, anlegen, loeschen } from "../../lib/sync";
  import { herunterladen, stammkundenCsv, verkaeufeCsv } from "../../lib/auswertung";
  import { suche } from "../../lib/erfassung";
  import { strassenLaden } from "../../lib/osm";

  // ---------- Saison ----------
  let saison = $state<Partial<Saison>>({});
  let saisonId = $state("");
  let saisonMeldung = $state("");
  $effect(() => {
    const s = $aktiveSaison;
    if (s && s.id !== saisonId) {
      saisonId = s.id;
      saison = { ...s };
    }
  });

  async function saisonSpeichern() {
    if (!saisonId) return;
    await aendern("saisons", saisonId, {
      startbestand: Number(saison.startbestand) || 0,
      baumnr_max: Number(saison.baumnr_max) || 270,
      preis_min: Number(saison.preis_min) || 0,
      preis_max: Number(saison.preis_max) || 0,
      plz: String(saison.plz ?? "").trim(),
      ort: String(saison.ort ?? "").trim(),
      sumup_affiliate_key: String(saison.sumup_affiliate_key ?? "").trim(),
    });
    saisonMeldung = "Gespeichert.";
    setTimeout(() => (saisonMeldung = ""), 2500);
  }

  // ---------- Fahrer ----------
  let neuerFahrer = $state("");
  async function fahrerAnlegen() {
    const name = neuerFahrer.trim();
    if (!name) return;
    if (($fahrerListe ?? []).some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      alert("Diesen Fahrer gibt es schon.");
      return;
    }
    await anlegen("fahrer", { name, aktiv: true });
    neuerFahrer = "";
  }

  // ---------- Stammkunden ----------
  let kundenSuche = $state("");
  let bearbeitet = $state<Basis | null>(null);
  const kundenTreffer = $derived(
    kundenSuche.trim().length >= 2
      ? suche($stammkundenListe ?? [], kundenSuche, (k: Basis) => `${k.name} ${k.adresse}`, 30)
      : ($stammkundenListe ?? []).slice(0, 30)
  );

  function kundeNeu() {
    bearbeitet = { id: "", name: "", adresse: "", email: "", notiz: "" };
  }

  async function kundeSpeichern() {
    if (!bearbeitet || !String(bearbeitet.name).trim()) return;
    const daten = {
      name: String(bearbeitet.name).trim(),
      adresse: String(bearbeitet.adresse ?? "").trim(),
      email: String(bearbeitet.email ?? "").trim(),
      notiz: String(bearbeitet.notiz ?? "").trim(),
    };
    if (bearbeitet.id) await aendern("stammkunden", bearbeitet.id, daten);
    else await anlegen("stammkunden", daten);
    bearbeitet = null;
  }

  async function kundeLoeschen(k: Basis) {
    if (!confirm(`Stammkunde „${k.name}“ löschen?`)) return;
    await loeschen("stammkunden", k.id);
    bearbeitet = null;
  }

  // ---------- Straßen ----------
  let neueStrasse = $state("");
  let neuerStadtteil = $state("");
  const letzteStrassen = liveQuery(async () => (await db.strassen.toArray()).sort((a, b) => String(a.name).localeCompare(String(b.name))));
  const strassenTreffer = $derived(suche($letzteStrassen ?? [], neueStrasse, (s: Basis) => String(s.name), 5));

  async function strasseAnlegen() {
    const name = neueStrasse.trim();
    if (!name) return;
    if (($letzteStrassen ?? []).some((s) => String(s.name).toLowerCase() === name.toLowerCase())) {
      alert("Diese Straße gibt es schon.");
      return;
    }
    await anlegen("strassen", { name, stadtteil: neuerStadtteil.trim(), plz: saison.plz ?? "", ort: saison.ort ?? "" });
    neueStrasse = "";
    neuerStadtteil = "";
  }

  // Straßen aus OpenStreetMap ergänzen (nur fehlende; vorhandene bleiben unverändert)
  let osmLaeuft = $state(false);
  let osmMeldung = $state("");
  async function osmLaden() {
    const ort = String(saison.ort ?? "").trim();
    if (!ort) {
      osmMeldung = "Bitte zuerst den Ort in der Saison eintragen.";
      return;
    }
    osmLaeuft = true;
    osmMeldung = "Lade Straßen von OpenStreetMap …";
    try {
      const { strassen: gefunden } = await strassenLaden(ort);
      const vorhanden = new Set(
        ($letzteStrassen ?? []).filter((s) => String(s.ort ?? "").toLowerCase() === ort.toLowerCase() || !s.ort).map((s) => String(s.name).toLowerCase())
      );
      const neu = gefunden.filter((s) => !vorhanden.has(s.name.toLowerCase()));
      for (const s of neu) {
        await anlegen("strassen", { name: s.name, stadtteil: "", plz: saison.plz ?? "", ort, lat: s.lat, lng: s.lng });
      }
      osmMeldung = gefunden.length
        ? `${neu.length} Straßen neu eingetragen, ${gefunden.length - neu.length} waren schon da.`
        : `Keine Straßen für „${ort}“ gefunden – stimmt der Ortsname?`;
    } catch (err) {
      osmMeldung = navigator.onLine ? String(err instanceof Error ? err.message : err) : "Dafür wird Internet benötigt.";
    } finally {
      osmLaeuft = false;
    }
  }

  // ---------- Export ----------
  const datum = () => new Date().toISOString().slice(0, 10);
  function exportVerkaeufe() {
    herunterladen(`verkaeufe-${saison.jahr ?? ""}-${datum()}.csv`, verkaeufeCsv($alleVerkaeufe ?? [], $fahrerListe ?? []));
  }
  function exportKunden() {
    herunterladen(`stammkunden-${datum()}.csv`, stammkundenCsv($stammkundenListe ?? []));
  }
</script>

<!-- Saison -->
<h2>Saison {saison.jahr ?? ""}</h2>
<div class="karte">
  <div class="raster">
    <div class="feld"><label for="sb">Startbestand</label><input id="sb" type="number" inputmode="numeric" bind:value={saison.startbestand} /></div>
    <div class="feld"><label for="bm">Höchste Baumnummer</label><input id="bm" type="number" inputmode="numeric" bind:value={saison.baumnr_max} /></div>
    <div class="feld"><label for="pmin">Preis min. (€)</label><input id="pmin" type="number" inputmode="decimal" bind:value={saison.preis_min} /></div>
    <div class="feld"><label for="pmax">Preis max. (€)</label><input id="pmax" type="number" inputmode="decimal" bind:value={saison.preis_max} /></div>
    <div class="feld"><label for="plz">PLZ</label><input id="plz" type="text" bind:value={saison.plz} /></div>
    <div class="feld"><label for="ort">Ort</label><input id="ort" type="text" bind:value={saison.ort} /></div>
  </div>
  <div class="feld"><label for="sumup">SumUp-Affiliate-Key</label><input id="sumup" type="text" autocomplete="off" bind:value={saison.sumup_affiliate_key} /></div>
  <button class="knopf primaer" onclick={saisonSpeichern} disabled={!saisonId}>Saison speichern</button>
  {#if saisonMeldung}<span class="hinweis"> {saisonMeldung}</span>{/if}
</div>

<!-- Fahrer -->
<h2>Fahrer</h2>
<div class="karte">
  {#each $fahrerListe ?? [] as f (f.id)}
    <label class="schalter">
      <input type="checkbox" checked={f.aktiv} onchange={(e) => aendern("fahrer", f.id, { aktiv: (e.currentTarget as HTMLInputElement).checked })} />
      <span class:inaktiv={!f.aktiv}>{f.name}</span>
    </label>
  {:else}
    <p class="hinweis">Noch keine Fahrer.</p>
  {/each}
  <div class="zeile">
    <input type="text" placeholder="Neuer Fahrer (Vorname)" bind:value={neuerFahrer} aria-label="Neuer Fahrer" />
    <button class="knopf" onclick={fahrerAnlegen} aria-label="Fahrer hinzufügen" title="Fahrer hinzufügen">➕</button>
  </div>
  <p class="hinweis">Häkchen = aktiv (erscheint in der Auswahl). Anmeldekonten verwaltest du im <a href="/_/" target="_blank" rel="noopener">Admin-Dashboard</a> unter „users“.</p>
</div>

<!-- Stammkunden -->
<h2>Stammkunden <span class="hinweis">({$stammkundenListe?.length ?? 0})</span></h2>
<div class="karte">
  {#if bearbeitet}
    <div class="feld"><label for="kn">Name</label><input id="kn" type="text" bind:value={bearbeitet.name} /></div>
    <div class="feld"><label for="ka">Adresse (Straße Nr, PLZ Ort)</label><input id="ka" type="text" bind:value={bearbeitet.adresse} /></div>
    <div class="feld"><label for="kno">Notiz (Abstellplatz)</label><input id="kno" type="text" bind:value={bearbeitet.notiz} /></div>
    <div class="feld"><label for="ke">E-Mail</label><input id="ke" type="email" bind:value={bearbeitet.email} /></div>
    <div class="zeile">
      <button class="knopf primaer" onclick={kundeSpeichern}>Speichern</button>
      <button class="knopf" onclick={() => (bearbeitet = null)}>Abbrechen</button>
      {#if bearbeitet.id}<button class="knopf gefahr" onclick={() => kundeLoeschen(bearbeitet!)} aria-label="Stammkunde löschen" title="Stammkunde löschen">🗑</button>{/if}
    </div>
  {:else}
    <div class="zeile">
      <input type="search" placeholder="Stammkunden suchen" bind:value={kundenSuche} aria-label="Stammkunden suchen" />
      <button class="knopf" onclick={kundeNeu}>➕ Neu</button>
    </div>
    {#each kundenTreffer as k (k.id)}
      <button class="eintrag" onclick={() => (bearbeitet = { ...k })}>
        <strong>{k.name}</strong>{#if k.notiz}<span class="hinweis"> ({k.notiz})</span>{/if}<br />
        <span class="hinweis">{k.adresse}</span>
      </button>
    {/each}
  {/if}
</div>

<!-- Straßen -->
<h2>Straßenverzeichnis <span class="hinweis">({$strassenAnzahl ?? 0})</span></h2>
<div class="karte">
  <div class="zeile">
    <input type="text" placeholder="Straße" bind:value={neueStrasse} aria-label="Neue Straße" />
    <input type="text" placeholder="Stadtteil" bind:value={neuerStadtteil} aria-label="Stadtteil" class="schmal" />
    <button class="knopf" onclick={strasseAnlegen} aria-label="Straße hinzufügen" title="Straße hinzufügen">➕</button>
  </div>
  {#if strassenTreffer.length}<p class="hinweis">Vorhanden: {strassenTreffer.map((s) => s.name).join(", ")}</p>{/if}
  <button class="knopf" onclick={osmLaden} disabled={osmLaeuft}>🗺️ Straßen von {saison.ort || "…"} aus OpenStreetMap laden</button>
  {#if osmMeldung}<p class="hinweis">{osmMeldung}</p>{/if}
  <p class="hinweis">Lädt alle Straßennamen des Ortes (mit Kartenposition) und ergänzt nur fehlende. Übertragen wird nur der Ortsname.</p>
</div>

<!-- Export -->
<h2>Export</h2>
<div class="karte">
  <div class="zeile">
    <button class="knopf" onclick={exportVerkaeufe}>⬇️ Verkäufe (CSV)</button>
    <button class="knopf" onclick={exportKunden}>⬇️ Stammkunden (CSV)</button>
  </div>
  <p class="hinweis">Öffnet sich in Excel/LibreOffice. Datensicherung des ganzen Servers: Admin-Dashboard → Settings → Backups.</p>
</div>

<style>
  .raster {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 0.75rem;
  }
  .zeile {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .zeile input {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    padding: 0 0.8rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
  }
  .zeile input.schmal {
    flex: 0.6;
  }
  .schalter {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
  }
  .schalter input {
    width: 22px;
    height: 22px;
  }
  .inaktiv {
    color: var(--grau);
    text-decoration: line-through;
  }
  .eintrag {
    display: block;
    width: 100%;
    text-align: left;
    padding: 0.7rem 0.2rem;
    border: none;
    border-bottom: 1px solid var(--rand);
    background: none;
    font: inherit;
    color: inherit;
  }
</style>
