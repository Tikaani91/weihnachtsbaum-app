<script lang="ts">
  let { titel, phase }: { titel: string; phase: string } = $props();
</script>

<div class="seite">
  <h1>{titel}</h1>
  <div class="karte hinweis">Diese Ansicht wird in Phase {phase} gebaut.</div>
</div>
