<script lang="ts">
  import { baeumeNeu } from "../lib/daten";
  import { gehe } from "../lib/navigation";
  import VerkaufZeile from "../komponenten/VerkaufZeile.svelte";
</script>

<div class="seite">
  <h1>Bäume „neu“ <span class="hinweis">({$baeumeNeu?.length ?? 0})</span></h1>
  {#if !$baeumeNeu}
    <p class="hinweis">Lade …</p>
  {:else if $baeumeNeu.length === 0}
    <p class="hinweis">Keine offenen Lieferungen.</p>
  {:else}
    {#each $baeumeNeu as v (v.id)}
      <VerkaufZeile {v} onclick={() => gehe("erfassen", v.id)} zusatz={v.preis ? `${v.preis.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}` : ""} />
    {/each}
  {/if}
  <p class="hinweis">Karte und „verladen“ folgen in Phase 4.</p>
</div>
