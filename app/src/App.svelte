<script lang="ts">
  import { onMount } from "svelte";
  import { benutzer, starten } from "./lib/verbindung";
  import { menue, seite, gehe } from "./lib/navigation";
  import Kopf from "./komponenten/Kopf.svelte";
  import Login from "./seiten/Login.svelte";
  import BaeumeNeu from "./seiten/BaeumeNeu.svelte";
  import MeineFahrt from "./seiten/MeineFahrt.svelte";
  import Bestand from "./seiten/Bestand.svelte";
  import Einstellungen from "./seiten/Einstellungen.svelte";
  import Platzhalter from "./seiten/Platzhalter.svelte";

  onMount(() => {
    void starten();
  });

  const punkte = $derived($benutzer ? menue($benutzer.rolle) : []);

  // Seite, die es für die Rolle nicht gibt -> zur ersten erlaubten
  $effect(() => {
    if (punkte.length && !punkte.some((p) => p.seite === $seite)) gehe(punkte[0].seite);
  });
</script>

{#if !$benutzer}
  <Login />
{:else}
  <Kopf />
  <main>
    {#if $seite === "neu"}
      <BaeumeNeu />
    {:else if $seite === "fahrt"}
      <MeineFahrt />
    {:else if $seite === "bestand"}
      <Bestand />
    {:else if $seite === "einstellungen"}
      <Einstellungen />
    {:else if $seite === "erfassen"}
      <Platzhalter titel="Baum erfassen" phase="3" />
    {:else if $seite === "uebersicht"}
      <Platzhalter titel="Übersicht" phase="5" />
    {/if}
  </main>
  <nav>
    {#each punkte as p (p.seite)}
      <button class:aktiv={$seite === p.seite} onclick={() => gehe(p.seite)}>
        <span class="symbol">{p.symbol}</span>
        <span>{p.titel}</span>
      </button>
    {/each}
  </nav>
{/if}

<style>
  nav {
    position: fixed;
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
