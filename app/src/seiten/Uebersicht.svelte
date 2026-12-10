<script lang="ts">
  // Admin-Bereich: Liste, Karte, Zahlen, Konten, Stammdaten (Reiter über #/uebersicht/<reiter>).
  import { onMount } from "svelte";
  import { gehe } from "../lib/navigation";
  import { pb } from "../lib/pb";
  import Liste from "./admin/Liste.svelte";
  import KartenAnsicht from "./admin/KartenAnsicht.svelte";
  import Auswertung from "./admin/Auswertung.svelte";
  import Konten from "./admin/Konten.svelte";
  import Stammdaten from "./admin/Stammdaten.svelte";

  let { reiter = "" }: { reiter?: string } = $props();

  const REITER = [
    ["liste", "📋", "Liste"],
    ["karte", "🗺️", "Karte"],
    ["auswertung", "📊", "Zahlen"],
    ["konten", "👥", "Konten"],
    ["stammdaten", "🗂️", "Daten"],
  ] as const;

  const aktiv = $derived(REITER.some(([r]) => r === reiter) ? reiter : "liste");

  // Offene Registrierungen als Zahl am Reiter "Konten"
  let offen = $state(0);
  onMount(async () => {
    try {
      offen = (await pb.collection("users").getList(1, 1, { filter: "freigegeben = false" })).totalItems;
    } catch {
      /* offline */
    }
  });
</script>

<div class="seite">
  <h1>Übersicht</h1>
  <div class="reiter" role="tablist">
    {#each REITER as [r, symbol, text] (r)}
      <button role="tab" aria-selected={aktiv === r} class:aktiv={aktiv === r} onclick={() => gehe("uebersicht", r)}>
        <span class="symbol">{symbol}</span>
        <span>{text}</span>
        {#if r === "konten" && offen > 0}<span class="zahl" title="{offen} neue Registrierung(en)">{offen}</span>{/if}
      </button>
    {/each}
  </div>
  {#if offen > 0 && aktiv !== "konten"}
    <button class="karte hinweis-neu" onclick={() => gehe("uebersicht", "konten")}>
      👥 {offen} neue Registrierung{offen === 1 ? "" : "en"} warten auf Freigabe
    </button>
  {/if}

  {#if aktiv === "liste"}
    <Liste />
  {:else if aktiv === "karte"}
    <KartenAnsicht />
  {:else if aktiv === "auswertung"}
    <Auswertung />
  {:else if aktiv === "konten"}
    <Konten onoffen={(n) => (offen = n)} />
  {:else}
    <Stammdaten />
  {/if}
</div>

<style>
  .reiter {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 0.3rem;
    margin-bottom: 1rem;
  }
  .reiter button {
    position: relative;
    min-height: 52px;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    background: #fff;
    font-size: 0.75rem;
    padding: 0.2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
  }
  .symbol {
    font-size: 1.1rem;
  }
  .reiter button.aktiv {
    background: var(--gruen);
    border-color: var(--gruen);
    color: #fff;
    font-weight: 700;
  }
  .zahl {
    position: absolute;
    top: -6px;
    right: -4px;
    min-width: 20px;
    height: 20px;
    border-radius: 10px;
    background: var(--rot);
    color: #fff;
    font-size: 0.7rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
  }
  .hinweis-neu {
    width: 100%;
    text-align: left;
    border-color: var(--orange);
    font: inherit;
    font-weight: 600;
  }
</style>
