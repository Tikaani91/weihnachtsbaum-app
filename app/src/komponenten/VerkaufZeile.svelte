<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Verkauf } from "../lib/db";

  let {
    v,
    zusatz = "",
    onclick,
    auswahl,
    onauswahl,
    gewaehlt = false,
    children,
  }: {
    v: Verkauf;
    zusatz?: string;
    onclick?: () => void;
    auswahl?: boolean; // Auswahlkästchen anzeigen (undefined = keins)
    onauswahl?: () => void;
    gewaehlt?: boolean; // auf der Karte markiert
    children?: Snippet; // zusätzliche Knöpfe unter der Zeile
  } = $props();
</script>

<div class="zeile karte status-{v.status}" class:gewaehlt>
  <div class="kopf">
    {#if auswahl !== undefined}
      <label class="kasten" aria-label="Baum {v.baum_nr} auswählen">
        <input type="checkbox" checked={auswahl} onchange={() => onauswahl?.()} />
      </label>
    {/if}
    <svelte:element this={onclick ? "button" : "div"} class="haupt" {onclick} role={onclick ? "button" : undefined}>
      <div class="nr">{v.baum_nr || "–"}</div>
      <div class="inhalt">
        <div class="name">
          {v.name || "Mitnahme"}{#if v.notiz}{" "}<span class="notiz">({v.notiz})</span>{/if}
        </div>
        {#if v.adresse}<div class="adresse">{v.adresse.split(",")[0]}</div>{/if}
        {#if zusatz}<div class="hinweis">{zusatz}</div>{/if}
        {#if v._fehler}<div class="fehler">⚠️ Vom Server abgelehnt: {v._fehler} – bitte bearbeiten</div>{/if}
      </div>
      {#if v._lokal}<span class="lokal" title="Noch nicht beim Server">⏳</span>{/if}
    </svelte:element>
  </div>
  {#if children}<div class="aktionen">{@render children()}</div>{/if}
</div>

<style>
  .zeile {
    border-left: 6px solid var(--grau);
    padding: 0.75rem;
  }
  .gewaehlt {
    box-shadow: 0 0 0 3px var(--gruen);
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
  .kopf {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .kasten {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
  }
  .kasten input {
    width: 26px;
    height: 26px;
  }
  .haupt {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.9rem;
    background: none;
    border: none;
    padding: 0;
    text-align: left;
    font: inherit;
    color: inherit;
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
  .aktionen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .aktionen :global(.knopf) {
    flex: 1;
    min-width: 0;
    padding: 0 0.5rem;
    white-space: nowrap;
  }
  .aktionen :global(.knopf.primaer) {
    flex: 2;
  }
  .aktionen :global(.knopf.klein) {
    flex: 0 0 48px;
  }
</style>
