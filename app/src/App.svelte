<script lang="ts">
  import { onMount } from "svelte";
  import { benutzer, starten } from "./lib/verbindung";
  import { menue, ort, gehe } from "./lib/navigation";
  import { sumupRueckmeldungMerken } from "./lib/sumup";
  import Kopf from "./komponenten/Kopf.svelte";
  import Login from "./seiten/Login.svelte";
  import BaeumeNeu from "./seiten/BaeumeNeu.svelte";
  import MeineFahrt from "./seiten/MeineFahrt.svelte";
  import Bestand from "./seiten/Bestand.svelte";
  import Einstellungen from "./seiten/Einstellungen.svelte";
  import Erfassen from "./seiten/Erfassen.svelte";
  import Uebersicht from "./seiten/Uebersicht.svelte";
  import WarteAufFreigabe from "./seiten/WarteAufFreigabe.svelte";

  // Rücksprung aus der SumUp-App (/sumup?smp-status=…) vor allem anderen auswerten
  sumupRueckmeldungMerken();

  onMount(() => {
    void starten();
  });

  const punkte = $derived($benutzer ? menue($benutzer.rolle) : []);

  // Seite, die es für die Rolle nicht gibt -> zur ersten erlaubten
  $effect(() => {
    // Bearbeiten (#/erfassen/<id>) ist für alle Rollen erlaubt
    const erlaubt = punkte.some((p) => p.seite === $ort.seite) || ($ort.seite === "erfassen" && !!$ort.id);
    if (punkte.length && !erlaubt) gehe(punkte[0].seite);
  });
</script>

{#if !$benutzer}
  <Login />
{:else if !$benutzer.freigegeben}
  <WarteAufFreigabe />
{:else}
  <Kopf />
  <main>
    {#if $ort.seite === "neu"}
      <BaeumeNeu />
    {:else if $ort.seite === "fahrt"}
      <MeineFahrt />
    {:else if $ort.seite === "bestand"}
      <Bestand />
    {:else if $ort.seite === "einstellungen"}
      <Einstellungen />
    {:else if $ort.seite === "erfassen"}
      {#key $ort.id}<Erfassen id={$ort.id} />{/key}
    {:else if $ort.seite === "uebersicht"}
      <Uebersicht reiter={$ort.id} />
    {/if}
  </main>
  <nav>
    {#each punkte as p (p.seite)}
      <button class:aktiv={$ort.seite === p.seite} onclick={() => gehe(p.seite)}>
        <span class="symbol">{p.symbol}</span>
        <span>{p.titel}</span>
      </button>
    {/each}
  </nav>
{/if}

<style>
  nav {
    position: fixed;
    z-index: 1000; /* über der Karte */
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    background: #fff;
    border-top: 1px solid var(--rand);
    padding-bottom: env(safe-area-inset-bottom);
  }
  nav button {
    flex: 1;
    min-height: 64px;
    border: none;
    background: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 0.75rem;
    color: var(--grau);
  }
  nav button.aktiv {
    color: var(--gruen);
    font-weight: 700;
  }
  .symbol {
    font-size: 1.4rem;
  }
</style>
