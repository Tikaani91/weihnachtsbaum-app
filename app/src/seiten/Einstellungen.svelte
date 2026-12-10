<script lang="ts">
  import { liveQuery } from "dexie";
  import { db } from "../lib/db";
  import { fahrerListe } from "../lib/daten";
  import { geraet } from "../lib/geraet";
  import { fehlertext } from "../lib/pb";
  import { abgleichen, aendern, fehlerVerwerfen, neuanlageVerwerfen, syncZustand } from "../lib/sync";
  import { gehe } from "../lib/navigation";
  import Login from "./Login.svelte";
  import { abmelden, benutzer, fahrerAnlegenUndWaehlen, profilAendern, type Rolle } from "../lib/verbindung";

  const abgelehnt = liveQuery(() => db.outbox.filter((e) => !!e.fehler).toArray());

  let meldung = $state("");
  let speichert = $state(false);

  async function profil(daten: { rolle?: Rolle; fahrer?: string }) {
    meldung = "";
    speichert = true;
    try {
      await profilAendern(daten);
    } catch (err) {
      meldung = navigator.onLine ? fehlertext(err) : "Rolle und Fahrer lassen sich nur mit Internet ändern.";
    } finally {
      speichert = false;
    }
  }

  let neuerName = $state("");

  async function eigenenNamenEintragen() {
    meldung = "";
    speichert = true;
    try {
      await fahrerAnlegenUndWaehlen(neuerName);
      neuerName = "";
    } catch (err) {
      meldung = navigator.onLine ? fehlertext(err) : "Den Namen eintragen geht nur mit Internet.";
    } finally {
      speichert = false;
    }
  }

  const zeit = (iso: string) => (iso ? new Date(iso).toLocaleTimeString("de-DE") : "noch nie");
</script>

<div class="seite">
  <h1>Einstellungen</h1>

  {#if $syncZustand.anmeldungNoetig}
    <div class="karte warnung"><Login erneut /></div>
  {/if}

  {#if $benutzer}
    <h2>Konto</h2>
    <div class="karte">
      <p>
        {#if $benutzer.name}<strong>{$benutzer.name}</strong><br /><span class="hinweis">{$benutzer.email}</span>
        {:else}<strong>{$benutzer.email}</strong>{/if}
      </p>

      {#if $benutzer.kassengeraet}
        <p class="hinweis">Kassengerät: Rolle ist fest auf „Verkauf“ eingestellt.</p>
      {:else if $benutzer.rolle === "admin"}
        <p class="hinweis">Rolle: Admin (alle Funktionen).</p>
      {:else}
        <div class="feld">
          <span class="beschriftung">Rolle</span>
          <div class="umschalter">
            {#each [["verkauf", "Verkauf"], ["fahrer", "Fahrer"]] as [wert, text] (wert)}
              <button
                class="knopf"
                class:primaer={$benutzer.rolle === wert}
                disabled={speichert}
                onclick={() => profil({ rolle: wert as Rolle })}>{text}</button
              >
            {/each}
          </div>
        </div>
      {/if}

      {#if !$benutzer.kassengeraet && ($benutzer.rolle === "fahrer" || $benutzer.rolle === "admin")}
        <div class="feld">
          <label for="fahrer">Dein Name (Fahrer)</label>
          <select
            id="fahrer"
            value={$benutzer.fahrer}
            disabled={speichert}
            onchange={(e) => profil({ fahrer: (e.currentTarget as HTMLSelectElement).value })}
          >
            <option value="">– bitte wählen –</option>
            {#each ($fahrerListe ?? []).filter((f) => f.aktiv || f.id === $benutzer?.fahrer) as f (f.id)}
              <option value={f.id}>{f.name}</option>
            {/each}
          </select>
          {#if $benutzer.rolle === "fahrer" && !$benutzer.fahrer}<span class="fehler">Bitte auswählen oder unten eintragen.</span>{/if}
        </div>
        <details class="neuer-fahrer" open={!$benutzer.fahrer && ($fahrerListe?.length ?? 0) === 0}>
          <summary>Dein Name fehlt in der Liste?</summary>
          <div class="eintragen">
            <input type="text" placeholder="Vorname" maxlength="50" bind:value={neuerName} aria-label="Eigener Fahrername" />
            <button class="knopf primaer" disabled={speichert || neuerName.trim().length < 2} onclick={eigenenNamenEintragen}>Eintragen</button>
          </div>
        </details>
      {/if}
      {#if meldung}<p class="fehler">{meldung}</p>{/if}
    </div>
  {/if}

  <h2>Dieses Gerät</h2>
  <div class="karte">
    <div class="feld">
      <label for="geraet">Gerätename (z. B. „Kasse 1“)</label>
      <input id="geraet" type="text" maxlength="50" bind:value={$geraet.name} />
    </div>
    <label class="schalter">
      <input type="checkbox" bind:checked={$geraet.sumup} />
      SumUp installiert (Kartenzahlung anbieten)
    </label>
    <div class="feld">
      <label for="navi">Navigation öffnen mit</label>
      <select id="navi" bind:value={$geraet.navi}>
        <option value="google">Google Maps</option>
        <option value="apple">Apple Karten</option>
      </select>
    </div>
  </div>

  <h2>Abgleich</h2>
  <div class="karte">
    <p>
      {$syncZustand.online ? "Online" : "Offline"} · letzter Abgleich: {zeit($syncZustand.letzter)}<br />
      <span class="hinweis">Noch nicht gesendet: {$syncZustand.offen}</span>
    </p>
    {#if $syncZustand.meldung}<p class="fehler">{$syncZustand.meldung}</p>{/if}
    <button class="knopf" onclick={() => abgleichen()} disabled={$syncZustand.laeuft}>Jetzt abgleichen</button>

    {#if $abgelehnt && $abgelehnt.length > 0}
      <h2 class="fehler">Vom Server abgelehnt ({$abgelehnt.length})</h2>
      <p class="hinweis">Diese Änderungen wurden nicht übernommen. Auf dem Gerät gilt wieder der Stand vom Server.</p>
      {#each $abgelehnt as e (e.nr)}
        <div class="abgelehnt">
          <p><strong>{e.op === "create" ? "Neuer Eintrag" : "Änderung"} ({e.collection})</strong>: {e.fehler}</p>
          {#if e.op === "create"}
            <p class="hinweis">Der Eintrag ist noch auf diesem Gerät gespeichert. Bitte korrigieren (z. B. andere Baumnummer) – er wird dann erneut gesendet.</p>
            <div class="umschalter">
              {#if e.collection === "verkaeufe"}<button class="knopf primaer" onclick={() => gehe("erfassen", e.recordId)}>✏️ Korrigieren</button>{/if}
              <button class="knopf" onclick={() => aendern(e.collection, e.recordId, {})}>↻ Erneut senden</button>
              <button class="knopf gefahr" onclick={() => confirm("Eintrag endgültig verwerfen?") && neuanlageVerwerfen(e.collection, e.recordId)}>🗑</button>
            </div>
          {/if}
        </div>
      {/each}
      {#if $abgelehnt.some((e) => e.op !== "create")}
        <button class="knopf" onclick={() => fehlerVerwerfen()}>Hinweise zu Änderungen löschen</button>
      {/if}
    {/if}
  </div>

  <h2>Abmelden</h2>
  <div class="karte">
    <p class="hinweis">Beim Abmelden werden alle Daten von diesem Gerät gelöscht.</p>
    <button class="knopf gefahr" onclick={() => abmelden()}>Abmelden</button>
  </div>

  <p class="hinweis">Version {__APP_VERSION__}</p>
</div>

<style>
  .umschalter {
    display: flex;
    gap: 0.5rem;
  }
  .neuer-fahrer summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    color: var(--gruen);
    font-weight: 600;
  }
  .eintragen {
    display: flex;
    gap: 0.5rem;
  }
  .eintragen input {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    padding: 0 0.8rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
  }
  .warnung {
    border-color: var(--rot);
  }
  .abgelehnt {
    border-top: 1px solid var(--rand);
    padding-top: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .umschalter .knopf {
    flex: 1;
  }
  .beschriftung {
    font-weight: 600;
    font-size: 0.9rem;
  }
  .schalter {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 48px;
  }
  .schalter input {
    width: 24px;
    height: 24px;
  }
</style>
