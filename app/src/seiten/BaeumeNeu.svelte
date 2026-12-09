<script lang="ts">
  // Ansicht „Bäume neu“ (Karte + Liste). Fahrer wählen hier Bäume aus und verladen sie.
  import { SvelteSet } from "svelte/reactivity";
  import { baeumeNeu } from "../lib/daten";
  import { gehe } from "../lib/navigation";
  import { benutzer } from "../lib/verbindung";
  import { geraet } from "../lib/geraet";
  import { darf, naviLink, verladen } from "../lib/auslieferung";
  import VerkaufZeile from "../komponenten/VerkaufZeile.svelte";
  import Karte from "../komponenten/Karte.svelte";
  import AnsichtUmschalter from "../komponenten/AnsichtUmschalter.svelte";

  let ansicht = $state<"karte" | "liste">("liste");
  let gewaehlt = $state("");
  const auswahl = new SvelteSet<string>();

  const fahrerId = $derived($benutzer?.fahrer ?? "");
  const kannVerladen = $derived(!!$benutzer && darf($benutzer.rolle, "neu", "verladen") && !!fahrerId);
  const liste = $derived($baeumeNeu ?? []);
  const gewaehlterBaum = $derived(liste.find((b) => b.id === gewaehlt));

  // Ausgewählte, die inzwischen nicht mehr "neu" sind (z. B. von anderem Fahrer verladen), entfernen
  $effect(() => {
    const ids = new Set(liste.map((b) => b.id));
    for (const id of auswahl) if (!ids.has(id)) auswahl.delete(id);
  });

  async function verladenBestaetigen(ids: string[]) {
    if (!ids.length) return;
    const nummern = liste.filter((b) => ids.includes(b.id)).map((b) => b.baum_nr).join(", ");
    if (!confirm(`${ids.length} Baum/Bäume verladen?\nNr. ${nummern}`)) return;
    await verladen(ids, fahrerId);
    auswahl.clear();
    gewaehlt = "";
  }

  function umschalten(id: string) {
    if (auswahl.has(id)) auswahl.delete(id);
    else auswahl.add(id);
  }

  const euro = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
</script>

<div class="seite">
  <h1>Bäume „neu“ <span class="hinweis">({liste.length})</span></h1>

  {#if $benutzer?.rolle === "fahrer" && !fahrerId}
    <div class="karte">
      Zum Verladen bitte zuerst deinen Fahrernamen wählen.
      <button class="knopf" onclick={() => gehe("einstellungen")}>Einstellungen</button>
    </div>
  {/if}

  <AnsichtUmschalter bind:ansicht schluessel="neu" />

  {#if !$baeumeNeu}
    <p class="hinweis">Lade …</p>
  {:else if ansicht === "karte"}
    <Karte baeume={liste} {gewaehlt} onwahl={(id) => (gewaehlt = id)} />
    {#if gewaehlterBaum}
      <VerkaufZeile v={gewaehlterBaum} gewaehlt zusatz={gewaehlterBaum.preis ? euro(gewaehlterBaum.preis) : ""}>
        {#if kannVerladen}
          <button class="knopf primaer" onclick={() => verladenBestaetigen([gewaehlterBaum.id])}>🚚 verladen</button>
        {/if}
        <a class="knopf" href={naviLink(gewaehlterBaum, $geraet.navi)} target="_blank" rel="noopener">🧭 Navi</a>
        <button class="knopf" onclick={() => gehe("erfassen", gewaehlterBaum.id)}>✏️</button>
      </VerkaufZeile>
    {:else if liste.length}
      <p class="hinweis">Tippe auf einen Baum in der Karte.</p>
    {/if}
  {:else if liste.length === 0}
    <p class="hinweis">Keine offenen Lieferungen.</p>
  {:else}
    {#if kannVerladen}
      <p class="hinweis">Bäume ankreuzen und unten „verladen“ tippen. Antippen öffnet den Baum zum Bearbeiten.</p>
    {/if}
    {#each liste as v (v.id)}
      <VerkaufZeile
        {v}
        onclick={() => gehe("erfassen", v.id)}
        auswahl={kannVerladen ? auswahl.has(v.id) : undefined}
        onauswahl={() => umschalten(v.id)}
        zusatz={v.preis ? euro(v.preis) : ""}
      />
    {/each}
  {/if}
</div>

{#if kannVerladen && auswahl.size > 0}
  <div class="leiste">
    <button class="knopf" onclick={() => auswahl.clear()}>✕</button>
    <button class="knopf primaer" onclick={() => verladenBestaetigen([...auswahl])}>🚚 {auswahl.size} verladen</button>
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
