<script lang="ts">
  // „Meine Fahrt“: eigene verladene Bäume, zuletzt verladen oben (liegt im Auto oben).
  import { SvelteSet } from "svelte/reactivity";
  import { meineFahrt } from "../lib/daten";
  import { benutzer } from "../lib/verbindung";
  import { gehe } from "../lib/navigation";
  import { geraet } from "../lib/geraet";
  import { naviLink, verschieben, zuruecksetzen, zustellen } from "../lib/auslieferung";
  import type { Verkauf } from "../lib/db";
  import VerkaufZeile from "../komponenten/VerkaufZeile.svelte";
  import Karte from "../komponenten/Karte.svelte";
  import AnsichtUmschalter from "../komponenten/AnsichtUmschalter.svelte";

  let ansicht = $state<"karte" | "liste">("liste");
  let gewaehlt = $state("");
  const auswahl = new SvelteSet<string>();

  const fahrerId = $derived($benutzer?.fahrer ?? "");
  const abfrage = $derived(meineFahrt(fahrerId));
  const liste = $derived(($abfrage ?? []) as Verkauf[]);
  const gewaehlterBaum = $derived(liste.find((b) => b.id === gewaehlt));

  $effect(() => {
    const ids = new Set(liste.map((b) => b.id));
    for (const id of auswahl) if (!ids.has(id)) auswahl.delete(id);
  });

  const nummern = (ids: string[]) => liste.filter((b) => ids.includes(b.id)).map((b) => b.baum_nr).join(", ");

  async function zugestellt(ids: string[]) {
    if (!ids.length || !confirm(`Als zugestellt markieren?\nNr. ${nummern(ids)}`)) return;
    await zustellen(ids);
    auswahl.clear();
    gewaehlt = "";
  }

  async function zurueck(ids: string[]) {
    if (!ids.length || !confirm(`Zurück auf „neu“ setzen (wieder ausladen)?\nNr. ${nummern(ids)}`)) return;
    await zuruecksetzen(ids);
    auswahl.clear();
    gewaehlt = "";
  }

  function umschalten(id: string) {
    if (auswahl.has(id)) auswahl.delete(id);
    else auswahl.add(id);
  }
</script>

<div class="seite">
  <h1>Meine Fahrt <span class="hinweis">({liste.length})</span></h1>

  {#if !fahrerId}
    <div class="karte">
      <p>Diesem Konto ist noch kein Fahrer zugeordnet.</p>
      <button class="knopf" onclick={() => gehe("einstellungen")}>Zu den Einstellungen</button>
    </div>
  {:else}
    <AnsichtUmschalter bind:ansicht schluessel="fahrt" />

    {#if !$abfrage}
      <p class="hinweis">Lade …</p>
    {:else if liste.length === 0}
      <p class="hinweis">Keine verladenen Bäume. Unter „Bäume neu“ verladen.</p>
    {:else if ansicht === "karte"}
      <Karte baeume={liste} {gewaehlt} onwahl={(id) => (gewaehlt = id)} />
      {#if gewaehlterBaum}
        <VerkaufZeile v={gewaehlterBaum} gewaehlt zusatz={`Tour-Position ${gewaehlterBaum.tour_pos}`}>
          <a class="knopf" href={naviLink(gewaehlterBaum, $geraet.navi)} target="_blank" rel="noopener">🧭 Navi</a>
          <button class="knopf primaer" onclick={() => zugestellt([gewaehlterBaum.id])}>✅ Zugestellt</button>
          <button class="knopf klein" onclick={() => zurueck([gewaehlterBaum.id])} title="Zurück auf neu">↩︎</button>
        </VerkaufZeile>
      {:else}
        <p class="hinweis">Tippe auf einen Baum in der Karte.</p>
      {/if}
    {:else}
      {#each liste as v, i (v.id)}
        <VerkaufZeile
          {v}
          onclick={() => gehe("erfassen", v.id)}
          auswahl={auswahl.has(v.id)}
          onauswahl={() => umschalten(v.id)}
          zusatz={`Tour-Position ${v.tour_pos}`}
        >
          <a class="knopf" href={naviLink(v, $geraet.navi)} target="_blank" rel="noopener">🧭 Navi</a>
          <button class="knopf primaer" onclick={() => zugestellt([v.id])}>✅ Zugestellt</button>
          <button class="knopf klein" disabled={i === 0} onclick={() => verschieben(liste, v.id, "hoch")} title="Nach oben">↑</button>
          <button class="knopf klein" disabled={i === liste.length - 1} onclick={() => verschieben(liste, v.id, "runter")} title="Nach unten">↓</button>
        </VerkaufZeile>
      {/each}
    {/if}
  {/if}
</div>

{#if auswahl.size > 0}
  <div class="leiste">
    <button class="knopf" onclick={() => zurueck([...auswahl])} title="Zurück auf neu">↩︎ {auswahl.size}</button>
    <button class="knopf primaer" onclick={() => zugestellt([...auswahl])}>✅ {auswahl.size} zugestellt</button>
  </div>
{/if}

<style>
  .leiste {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(64px + env(safe-area-inset-bottom));
    display: flex;
    gap: 0.5rem;
    padding: 0.6rem 1rem;
    background: #fff;
    border-top: 1px solid var(--rand);
    z-index: 1001;
  }
  .leiste .primaer {
    flex: 1;
    font-size: 1.1rem;
  }
  a.knopf {
    text-decoration: none;
  }
</style>
