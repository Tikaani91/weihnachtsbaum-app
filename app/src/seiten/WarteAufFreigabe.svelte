<script lang="ts">
  // Nach der Registrierung: Konto existiert, aber ein Admin muss es noch freigeben.
  import { onDestroy } from "svelte";
  import { abmelden, benutzer, freigabePruefen } from "../lib/verbindung";
  import { fehlertext } from "../lib/pb";

  let meldung = $state("");
  let laeuft = $state(false);

  async function pruefen(still = false) {
    laeuft = true;
    if (!still) meldung = "";
    try {
      const frei = await freigabePruefen();
      if (!frei && !still) meldung = "Noch nicht freigegeben.";
    } catch (err) {
      if (!still) meldung = navigator.onLine ? fehlertext(err) : "Kein Internet.";
    } finally {
      laeuft = false;
    }
  }

  // Alle 30 Sekunden still nachfragen
  const zeitgeber = setInterval(() => void pruefen(true), 30_000);
  onDestroy(() => clearInterval(zeitgeber));
</script>

<div class="seite warte">
  <div class="symbol">⏳</div>
  <h1>Konto wartet auf Freigabe</h1>
  <p>
    Hallo {$benutzer?.name || $benutzer?.email}! Dein Konto ist angelegt. Ein Admin muss es noch freigeben – danach
    geht es hier automatisch weiter.
  </p>
  <button class="knopf primaer" onclick={() => pruefen()} disabled={laeuft}>{laeuft ? "Prüfe …" : "Jetzt prüfen"}</button>
  {#if meldung}<p class="hinweis">{meldung}</p>{/if}
  <p><button class="knopf" onclick={() => abmelden()}>Abmelden</button></p>
</div>

<style>
  .warte {
    text-align: center;
    padding-top: 3rem;
  }
  .symbol {
    font-size: 3.5rem;
  }
</style>
