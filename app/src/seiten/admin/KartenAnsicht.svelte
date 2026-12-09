<script lang="ts">
  // Karten für den Admin: alle Lieferungen oder nur "unterwegs" / "neu" (F-AD-03).
  import { alleVerkaeufe, fahrerListe } from "../../lib/daten";
  import { gehe } from "../../lib/navigation";
  import type { Status } from "../../lib/db";
  import Karte from "../../komponenten/Karte.svelte";
  import VerkaufZeile from "../../komponenten/VerkaufZeile.svelte";

  let auswahl = $state<"alle" | Status>("verladen");
  let gewaehlt = $state("");

  const namen = $derived(new Map(($fahrerListe ?? []).map((f) => [f.id, f.name])));
  const baeume = $derived(
    ($alleVerkaeufe ?? []).filter((v) => v.lieferung && (auswahl === "alle" || v.status === auswahl))
  );
  const baum = $derived(baeume.find((b) => b.id === gewaehlt));
</script>

<div class="umschalter">
  {#each [["verladen", "🚚 Unterwegs"], ["neu", "🌲 Neu"], ["alle", "Alle"]] as [w, text] (w)}
    <button class="knopf" class:primaer={auswahl === w} onclick={() => ((auswahl = w as typeof auswahl), (gewaehlt = ""))}>{text}</button>
  {/each}
</div>
<p class="hinweis">{baeume.length} Lieferung(en) · 🔴 neu · 🟠 verladen · 🟢 geliefert</p>

{#key auswahl}
  <Karte {baeume} {gewaehlt} onwahl={(id) => (gewaehlt = id)} hoehe="60vh" />
{/key}

{#if baum}
  <VerkaufZeile
    v={baum}
    gewaehlt
    zusatz={[baum.status, (baum.fahrer || []).map((f) => namen.get(f) ?? "?").join(", ")].filter(Boolean).join(" · ")}
  >
    <button class="knopf" onclick={() => gehe("erfassen", baum.id)}>✏️ Bearbeiten</button>
  </VerkaufZeile>
{/if}

<style>
  .umschalter {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }
  .umschalter .knopf {
    flex: 1;
    padding: 0 0.4rem;
  }
</style>
