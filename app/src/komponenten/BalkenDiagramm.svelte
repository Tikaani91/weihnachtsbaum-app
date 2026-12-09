<script lang="ts">
  // Waagerechtes Balkendiagramm: jeder Balken trägt Name und Zahl als Text (nicht nur Farbe).
  // Eine Reihe = eine Farbe; für den Status die bekannten Statusfarben.
  import type { Balken } from "../lib/auswertung";

  let {
    titel,
    balken,
    farbe = "var(--gruen)",
    farben = {},
    namen = {},
    leer = "Noch keine Daten.",
  }: {
    titel: string;
    balken: Balken[];
    farbe?: string;
    farben?: Record<string, string>;
    namen?: Record<string, string>;
    leer?: string;
  } = $props();

  const max = $derived(Math.max(1, ...balken.map((b) => b.anzahl)));
  const summe = $derived(balken.reduce((s, b) => s + b.anzahl, 0));
</script>

<figure class="karte">
  <figcaption>{titel}</figcaption>
  {#if balken.length === 0 || summe === 0}
    <p class="hinweis">{leer}</p>
  {:else}
    <div class="liste" role="table" aria-label={titel}>
      {#each balken as b (b.schluessel)}
        <div class="zeile" role="row" title="{namen[b.schluessel] ?? b.name}: {b.anzahl} ({Math.round((b.anzahl / summe) * 100)} %)">
          <span class="name" role="cell">{namen[b.schluessel] ?? b.name}</span>
          <span class="spur" role="cell">
            <span class="balken" style:width="{(b.anzahl / max) * 100}%" style:background={farben[b.schluessel] ?? farbe}></span>
          </span>
          <span class="zahl" role="cell">{b.anzahl}</span>
        </div>
      {/each}
    </div>
  {/if}
</figure>

<style>
  figure {
    margin: 0 0 0.75rem;
  }
  figcaption {
    font-weight: 700;
    margin-bottom: 0.6rem;
  }
  .zeile {
    display: grid;
    grid-template-columns: minmax(5rem, 32%) 1fr 2.5rem;
    align-items: center;
    gap: 0.6rem;
    min-height: 34px;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .spur {
    height: 14px;
    border-bottom: 1px solid var(--rand);
    display: flex;
    align-items: flex-end;
  }
  .balken {
    display: block;
    height: 12px;
    min-width: 4px;
    border-radius: 0 4px 4px 0;
  }
  .zahl {
    text-align: right;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
