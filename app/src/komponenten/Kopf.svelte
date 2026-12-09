<script lang="ts">
  import { syncZustand, abgleichen } from "../lib/sync";
  import { benutzer } from "../lib/verbindung";
  import { gehe } from "../lib/navigation";

  const rollenText = { verkauf: "Verkauf", fahrer: "Fahrer", admin: "Admin" } as const;

  const status = $derived.by(() => {
    const z = $syncZustand;
    if (z.anmeldungNoetig) return { klasse: "fehler", text: "Neu anmelden" };
    if (z.fehler > 0) return { klasse: "fehler", text: `${z.fehler} abgelehnt` };
    if (!z.online) return { klasse: "offline", text: z.offen ? `Offline · ${z.offen} offen` : "Offline" };
    if (z.laeuft) return { klasse: "laeuft", text: "Abgleich …" };
    if (z.offen > 0) return { klasse: "offen", text: `${z.offen} offen` };
    return { klasse: "ok", text: "Aktuell" };
  });
</script>

<header>
  <div class="titel">
    <strong class="name">🌲 Bäume</strong>
    {#if $benutzer}<span class="rolle">{rollenText[$benutzer.rolle]}</span>{/if}
  </div>
  <button
    class="sync {status.klasse}"
    onclick={() => (status.klasse === "fehler" ? gehe("einstellungen") : abgleichen())}
    title="Abgleich mit dem Server"
  >
    <span class="punkt"></span>{status.text}
  </button>
</header>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 1000; /* über der Karte (Leaflet nutzt bis 1000 intern: Panes 400–700) */
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: calc(0.6rem + env(safe-area-inset-top)) 1rem 0.6rem;
    background: var(--gruen);
    color: #fff;
  }
  .titel {
    display: flex;
    min-width: 0;
    white-space: nowrap;
    align-items: center;
    gap: 0.5rem;
  }
  .rolle {
    font-size: 0.8rem;
    background: rgba(255, 255, 255, 0.2);
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
  }
  .sync {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 36px;
    padding: 0 0.7rem;
    border-radius: 999px;
    border: none;
    background: rgba(255, 255, 255, 0.92);
    color: var(--text);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .punkt {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #2ecc71;
  }
  .offline .punkt {
    background: var(--grau);
  }
  .offen .punkt,
  .laeuft .punkt {
    background: var(--orange);
  }
  .fehler .punkt {
    background: var(--rot);
  }
</style>
