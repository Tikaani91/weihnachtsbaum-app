<script lang="ts">
  // Admin-Bereich: Liste, Karte, Auswertung, Stammdaten (Reiter über #/uebersicht/<reiter>).
  import { gehe } from "../lib/navigation";
  import Liste from "./admin/Liste.svelte";
  import KartenAnsicht from "./admin/KartenAnsicht.svelte";
  import Auswertung from "./admin/Auswertung.svelte";
  import Stammdaten from "./admin/Stammdaten.svelte";

  let { reiter = "" }: { reiter?: string } = $props();

  const REITER = [
    ["liste", "📋 Liste"],
    ["karte", "🗺️ Karte"],
    ["auswertung", "📊 Zahlen"],
    ["stammdaten", "🗂️ Stammdaten"],
  ] as const;

  const aktiv = $derived(REITER.some(([r]) => r === reiter) ? reiter : "liste");
</script>

<div class="seite">
  <h1>Übersicht</h1>
  <div class="reiter" role="tablist">
    {#each REITER as [r, text] (r)}
      <button role="tab" aria-selected={aktiv === r} class:aktiv={aktiv === r} onclick={() => gehe("uebersicht", r)}>{text}</button>
    {/each}
  </div>

  {#if aktiv === "liste"}
    <Liste />
  {:else if aktiv === "karte"}
    <KartenAnsicht />
  {:else if aktiv === "auswertung"}
    <Auswertung />
  {:else}
    <Stammdaten />
  {/if}
</div>

<style>
  .reiter {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.3rem;
    margin-bottom: 1rem;
  }
  .reiter button {
    min-height: 44px;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    background: #fff;
    font-size: 0.85rem;
    padding: 0 0.2rem;
  }
  .reiter button.aktiv {
    background: var(--gruen);
    border-color: var(--gruen);
    color: #fff;
    font-weight: 700;
  }
</style>
