<script lang="ts">
  // Übersicht aller Verkäufe der Saison: Suche, Filter, Bearbeiten, Löschen (F-AD-01, -02, -06).
  import { alleVerkaeufe, fahrerListe } from "../../lib/daten";
  import { filtern, type Filter } from "../../lib/auswertung";
  import { gehe } from "../../lib/navigation";
  import { loeschen } from "../../lib/sync";
  import VerkaufZeile from "../../komponenten/VerkaufZeile.svelte";

  let suche = $state("");
  let filter = $state<Filter>("alle");
  let anzahl = $state(50);

  const FILTER: [Filter, string][] = [
    ["alle", "Alle"],
    ["neu", "Neu"],
    ["verladen", "Unterwegs"],
    ["geliefert", "Geliefert"],
    ["mitnahme", "Mitnahme"],
  ];

  const namen = $derived(new Map(($fahrerListe ?? []).map((f) => [f.id, f.name])));
  const treffer = $derived(filtern($alleVerkaeufe ?? [], suche, filter));

  function zusatz(v: (typeof treffer)[number]): string {
    const teile = [`Nr. ${v.lfd_nr || "–"}`];
    if (v.preis) teile.push(v.preis.toLocaleString("de-DE", { style: "currency", currency: "EUR" }) + (v.bezahlart === "karte" ? " Karte" : " bar"));
    if (!v.bezahlt) teile.push("⚠️ nicht bezahlt");
    const f = (v.fahrer || []).map((id) => namen.get(id) ?? "?").join(", ");
    if (f) teile.push("🚚 " + f);
    const zeit = v.zeit_geliefert || v.zeit_verladen || v.zeit_neu;
    if (zeit) teile.push(new Date(zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }));
    return teile.join(" · ");
  }

  async function entfernen(id: string, text: string) {
    if (!confirm(`Verkauf „${text}“ endgültig löschen?\nDas lässt sich nicht rückgängig machen.`)) return;
    await loeschen("verkaeufe", id);
  }
</script>

<div class="feld">
  <input type="search" placeholder="Suche: Name, Adresse oder Nummer" bind:value={suche} aria-label="Suche" />
</div>
<div class="chips">
  {#each FILTER as [f, text] (f)}
    <button class="chip" class:aktiv={filter === f} onclick={() => (filter = f)}>{text}</button>
  {/each}
</div>
<p class="hinweis">{treffer.length} Treffer</p>

{#each treffer.slice(0, anzahl) as v (v.id)}
  <VerkaufZeile {v} zusatz={zusatz(v)}>
    <button class="knopf" onclick={() => gehe("erfassen", v.id)}>✏️ Bearbeiten</button>
    <button class="knopf gefahr klein" title="Löschen" aria-label="Verkauf löschen" onclick={() => entfernen(v.id, v.name || `Nr. ${v.lfd_nr}`)}>🗑</button>
  </VerkaufZeile>
{/each}
{#if treffer.length > anzahl}
  <button class="knopf breit" onclick={() => (anzahl += 50)}>Weitere {Math.min(50, treffer.length - anzahl)} anzeigen</button>
{/if}

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.5rem;
  }
  .chip {
    min-height: 40px;
    padding: 0 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--rand);
    background: #fff;
  }
  .chip.aktiv {
    background: var(--gruen);
    color: #fff;
    border-color: var(--gruen);
  }
  .breit {
    width: 100%;
  }
</style>
