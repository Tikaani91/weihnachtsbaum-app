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
