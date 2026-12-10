<script lang="ts">
  // Karte (OpenStreetMap über Leaflet) mit farbigen Markern je Status – wie die Kartenansichten in AppSheet.
  import { onMount } from "svelte";
  import L from "leaflet";
  import "leaflet/dist/leaflet.css";
  import type { Verkauf } from "../lib/db";

  let {
    baeume,
    gewaehlt = "",
    onwahl,
    hoehe = "55vh",
  }: { baeume: Verkauf[]; gewaehlt?: string; onwahl?: (id: string) => void; hoehe?: string } = $props();

  const WERDOHL: L.LatLngTuple = [51.2577, 7.7616];
  let element: HTMLDivElement;
  let karte = $state.raw<L.Map | null>(null);
  let ebene: L.LayerGroup | null = null;
  let ichMarker: L.CircleMarker | null = null;
  let eingepasst = false;

  onMount(() => {
    const k = L.map(element, { zoomControl: true, attributionControl: true }).setView(WERDOHL, 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
    }).addTo(k);
    ebene = L.layerGroup().addTo(k);
    karte = k;
    return () => k.remove();
  });

  const mitPosition = $derived(baeume.filter((b) => b.lat && b.lng));

  $effect(() => {
    const k = karte;
    const liste = mitPosition;
    const wahl = gewaehlt;
    if (!k || !ebene) return;
    ebene.clearLayers();
    for (const b of liste) {
      const icon = L.divIcon({
        className: "",
        html: `<div class="wb-marker wb-${b.status}${b.id === wahl ? " wb-gewaehlt" : ""}">${b.baum_nr || "•"}</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      L.marker([b.lat, b.lng], { icon, keyboard: false })
        .on("click", () => onwahl?.(b.id))
        .addTo(ebene);
    }
    if (!eingepasst && liste.length) {
      k.fitBounds(L.latLngBounds(liste.map((b) => [b.lat, b.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 16 });
      eingepasst = true;
    }
  });

  function meinStandort() {
    if (!karte || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos: L.LatLngTuple = [p.coords.latitude, p.coords.longitude];
        ichMarker?.remove();
        ichMarker = L.circleMarker(pos, { radius: 9, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }).addTo(karte!);
        karte!.setView(pos, Math.max(karte!.getZoom(), 15));
      },
      () => alert("Standort nicht verfügbar. Bitte Standortfreigabe für die App erlauben."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function alleZeigen() {
    if (!karte || !mitPosition.length) return;
    karte.fitBounds(L.latLngBounds(mitPosition.map((b) => [b.lat, b.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 16 });
  }
</script>

<div class="rahmen" style:height={hoehe}>
  <div class="karte-element" bind:this={element}></div>
  <div class="knoepfe">
    <button onclick={meinStandort} title="Mein Standort">📍</button>
    <button onclick={alleZeigen} title="Alle Bäume zeigen">🌲</button>
  </div>
</div>
{#if baeume.length > mitPosition.length}
  <p class="hinweis">{baeume.length - mitPosition.length} Baum/Bäume noch ohne Kartenposition – der Server ermittelt sie innerhalb von etwa einer Minute (braucht Netz).</p>
{/if}

<style>
  .rahmen {
    position: relative;
    border-radius: var(--radius);
    overflow: hidden;
    border: 1px solid var(--rand);
    margin-bottom: 0.75rem;
  }
  .karte-element {
    position: absolute;
    inset: 0;
  }
  .knoepfe {
    position: absolute;
    right: 10px;
    bottom: 24px;
    z-index: 500;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .knoepfe button {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px solid var(--rand);
    background: #fff;
    font-size: 1.3rem;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
</style>
