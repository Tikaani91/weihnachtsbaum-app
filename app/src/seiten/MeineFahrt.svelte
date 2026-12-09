<script lang="ts">
  import { meineFahrt } from "../lib/daten";
  import { benutzer } from "../lib/verbindung";
  import { gehe } from "../lib/navigation";
  import VerkaufZeile from "../komponenten/VerkaufZeile.svelte";

  const fahrerId = $derived($benutzer?.fahrer ?? "");
  const liste = $derived(meineFahrt(fahrerId));
</script>

<div class="seite">
  <h1>Meine Fahrt</h1>
  {#if !fahrerId}
    <div class="karte">
      <p>Diesem Konto ist noch kein Fahrer zugeordnet.</p>
      <button class="knopf" onclick={() => gehe("einstellungen")}>Zu den Einstellungen</button>
    </div>
  {:else if !$liste}
    <p class="hinweis">Lade …</p>
  {:else if $liste.length === 0}
    <p class="hinweis">Keine verladenen Bäume.</p>
  {:else}
    {#each $liste as v (v.id)}
      <VerkaufZeile {v} onclick={() => gehe("erfassen", v.id)} zusatz={`Tour-Position ${v.tour_pos}`} />
    {/each}
  {/if}
  <p class="hinweis">Karte, Navigation und „zugestellt“ folgen in Phase 4.</p>
</div>
