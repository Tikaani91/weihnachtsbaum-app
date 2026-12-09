<script lang="ts">
  // Umschalter Karte / Liste; die Wahl bleibt je Seite auf dem Gerät gespeichert.
  import { untrack } from "svelte";

  let { ansicht = $bindable(), schluessel }: { ansicht: "karte" | "liste"; schluessel: string } = $props();

  const gespeichert = localStorage.getItem("wb-ansicht-" + untrack(() => schluessel));
  if (gespeichert === "karte" || gespeichert === "liste") ansicht = gespeichert;

  function setzen(a: "karte" | "liste") {
    ansicht = a;
    localStorage.setItem("wb-ansicht-" + schluessel, a);
  }
</script>

<div class="umschalter">
  <button class="knopf" class:primaer={ansicht === "karte"} onclick={() => setzen("karte")}>🗺️ Karte</button>
  <button class="knopf" class:primaer={ansicht === "liste"} onclick={() => setzen("liste")}>📋 Liste</button>
</div>

<style>
  .umschalter {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .umschalter .knopf {
    flex: 1;
  }
</style>
