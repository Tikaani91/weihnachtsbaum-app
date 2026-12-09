<script lang="ts">
  // Zahlen und Diagramme (F-AD-04, -05): Beladung je Fahrer, Status, Lieferung ja/nein, Fahrerwertung, Umsatz.
  import { alleVerkaeufe, bestand, fahrerListe } from "../../lib/daten";
  import { jeFahrer, kennzahlen, statusVerteilung } from "../../lib/auswertung";
  import BalkenDiagramm from "../../komponenten/BalkenDiagramm.svelte";

  const v = $derived($alleVerkaeufe ?? []);
  const f = $derived($fahrerListe ?? []);
  const k = $derived(kennzahlen(v));
  const euro = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
</script>

<div class="kacheln">
  <div class="karte kachel"><span class="zahl">{k.verkauft}</span><span>verkauft</span></div>
  <div class="karte kachel"><span class="zahl">{$bestand?.aufLager ?? "–"}</span><span>noch auf Lager</span></div>
  <div class="karte kachel"><span class="zahl">{k.lieferung}</span><span>Lieferung</span></div>
  <div class="karte kachel"><span class="zahl">{k.mitnahme}</span><span>Mitnahme</span></div>
  <div class="karte kachel breit2"><span class="zahl">{euro(k.umsatz)}</span><span>Umsatz · bar {euro(k.bar)} · Karte {euro(k.karte)}</span></div>
  {#if k.offenBezahlt > 0}
    <div class="karte kachel breit2 warnung"><span class="zahl">⚠️ {k.offenBezahlt}</span><span>Verkäufe ohne „bezahlt“</span></div>
  {/if}
</div>

<BalkenDiagramm
  titel="Lieferungen nach Status"
  balken={statusVerteilung(v)}
  farben={{ neu: "var(--rot)", verladen: "var(--orange)", geliefert: "#2e9e4f" }}
  namen={{ neu: "🔴 neu", verladen: "🟠 verladen", geliefert: "🟢 geliefert" }}
/>
<BalkenDiagramm titel="Beladung der Fahrzeuge (gerade unterwegs)" balken={jeFahrer(v, f, "verladen")} leer="Gerade ist nichts verladen." />
<BalkenDiagramm titel="Fahrerwertung (zugestellte Bäume)" balken={jeFahrer(v, f, "geliefert")} leer="Noch nichts zugestellt." />

<style>
  .kacheln {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }
  .kachel {
    display: flex;
    flex-direction: column;
    margin: 0;
  }
  .breit2 {
    grid-column: span 2;
  }
  .zahl {
    font-size: 1.8rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .warnung {
    border-color: var(--orange);
  }
</style>
