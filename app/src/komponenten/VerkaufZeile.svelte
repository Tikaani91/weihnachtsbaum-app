<script lang="ts">
  import type { Verkauf } from "../lib/db";

  let { v, zusatz = "" }: { v: Verkauf; zusatz?: string } = $props();
</script>

<div class="zeile karte status-{v.status}">
  <div class="nr">{v.baum_nr || "–"}</div>
  <div class="inhalt">
    <div class="name">
      {v.name || "Mitnahme"}{#if v.notiz}{" "}<span class="notiz">({v.notiz})</span>{/if}
    </div>
    {#if v.adresse}<div class="adresse">{v.adresse.split(",")[0]}</div>{/if}
    {#if zusatz}<div class="hinweis">{zusatz}</div>{/if}
  </div>
  {#if v._lokal}<span class="lokal" title="Noch nicht beim Server">⏳</span>{/if}
</div>

<style>
  .zeile {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    border-left: 6px solid var(--grau);
  }
  .status-neu {
    border-left-color: var(--rot);
  }
  .status-verladen {
    border-left-color: var(--orange);
  }
  .status-geliefert {
    border-left-color: #2e9e4f;
  }
  .nr {
    font-size: 1.6rem;
    font-weight: 800;
    min-width: 3ch;
    text-align: center;
  }
  .inhalt {
    flex: 1;
    min-width: 0;
  }
  .name {
    font-size: 1.15rem;
    font-weight: 600;
  }
  .notiz {
    font-weight: 400;
    color: var(--grau);
  }
  .adresse {
    color: var(--grau);
  }
</style>
