<script lang="ts">
  import { bestand } from "../lib/daten";
</script>

<div class="seite">
  <h1>Bestand {#if $bestand?.jahr}{$bestand.jahr}{/if}</h1>
  {#if $bestand}
    <div class="kacheln">
      <div class="karte kachel gross"><span class="zahl">{$bestand.aufLager}</span><span>noch auf Lager</span></div>
      <div class="karte kachel"><span class="zahl">{$bestand.verkauft}</span><span>verkauft</span></div>
      <div class="karte kachel"><span class="zahl">{$bestand.startbestand}</span><span>Startbestand</span></div>
      <div class="karte kachel"><span class="zahl">{$bestand.lieferung}</span><span>davon Lieferung</span></div>
      <div class="karte kachel"><span class="zahl">{$bestand.mitnahme}</span><span>Mitnahme</span></div>
    </div>
    {#if $bestand.startbestand > 0}
      {@const anteil = Math.min(100, Math.round(($bestand.verkauft / $bestand.startbestand) * 100))}
      <div class="karte">
        <div class="fortschritt-text"><span>{anteil} % verkauft</span><span class="hinweis">{$bestand.verkauft} von {$bestand.startbestand}</span></div>
        <div class="spur" title="{$bestand.verkauft} verkauft, {$bestand.aufLager} auf Lager">
          <span class="balken" style:width="{anteil}%"></span>
        </div>
      </div>
    {/if}
    <h2>Lieferungen</h2>
    <div class="kacheln">
      <div class="karte kachel rot"><span class="zahl">{$bestand.neu}</span><span>neu</span></div>
      <div class="karte kachel orange"><span class="zahl">{$bestand.verladen}</span><span>verladen</span></div>
      <div class="karte kachel gruen"><span class="zahl">{$bestand.geliefert}</span><span>geliefert</span></div>
    </div>
  {/if}
</div>

<style>
  .kacheln {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
  }
  .kachel {
    display: flex;
    flex-direction: column;
    margin: 0;
  }
  .gross {
    grid-column: span 2;
    background: var(--gruen-hell);
  }
  .zahl {
    font-size: 2rem;
    font-weight: 800;
  }
  .fortschritt-text {
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    margin-bottom: 0.4rem;
  }
  .spur {
    height: 14px;
    border-radius: 7px;
    background: var(--gruen-hell);
    overflow: hidden;
  }
  .balken {
    display: block;
    height: 100%;
    background: var(--gruen);
    border-radius: 0 4px 4px 0;
  }
  .kacheln + .karte {
    margin-top: 0.75rem;
  }
  .rot .zahl {
    color: var(--rot);
  }
  .orange .zahl {
    color: var(--orange);
  }
  .gruen .zahl {
    color: #2e9e4f;
  }
</style>
