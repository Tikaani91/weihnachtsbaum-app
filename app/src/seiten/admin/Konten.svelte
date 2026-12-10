<script lang="ts">
  // Benutzerkonten (nur Admin, nur online): neue Registrierungen freigeben, Rolle/Kassengerät setzen, sperren.
  import { onMount } from "svelte";
  import type { RecordModel } from "pocketbase";
  import { pb, fehlertext } from "../../lib/pb";
  import { benutzer } from "../../lib/verbindung";
  import { fahrerListe } from "../../lib/daten";

  let { onoffen }: { onoffen?: (anzahl: number) => void } = $props();

  let konten = $state<RecordModel[]>([]);
  let laedt = $state(true);
  let meldung = $state("");

  const offen = $derived(konten.filter((k) => !k.freigegeben));
  const aktiv = $derived(konten.filter((k) => k.freigegeben));
  $effect(() => {
    if (!laedt) onoffen?.(offen.length);
  });
  const fahrerName = $derived(new Map(($fahrerListe ?? []).map((f) => [f.id, f.name])));

  async function laden() {
    laedt = true;
    meldung = "";
    try {
      konten = await pb.collection("users").getFullList({ sort: "-created" });
    } catch (err) {
      meldung = navigator.onLine ? fehlertext(err) : "Konten lassen sich nur mit Internet verwalten.";
    } finally {
      laedt = false;
    }
  }

  async function setzen(k: RecordModel, daten: Record<string, unknown>) {
    meldung = "";
    try {
      const neu = await pb.collection("users").update(k.id, daten);
      konten = konten.map((x) => (x.id === k.id ? neu : x));
    } catch (err) {
      meldung = fehlertext(err);
    }
  }

  async function ablehnen(k: RecordModel) {
    if (!confirm(`Registrierung von ${k.name || k.email} ablehnen und das Konto löschen?`)) return;
    try {
      await pb.collection("users").delete(k.id);
      konten = konten.filter((x) => x.id !== k.id);
    } catch (err) {
      meldung = fehlertext(err);
    }
  }

  async function sperren(k: RecordModel) {
    if (!confirm(`${k.name || k.email} sperren? Das Konto sieht dann keine Daten mehr.`)) return;
    await setzen(k, { freigegeben: false });
  }

  const datum = (iso: string) => new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  onMount(laden);
</script>

{#if meldung}<p class="fehler">{meldung}</p>{/if}

<h2>Neue Registrierungen <span class="hinweis">({offen.length})</span></h2>
{#if laedt}
  <p class="hinweis">Lade …</p>
{:else if offen.length === 0}
  <p class="hinweis">Keine offenen Registrierungen.</p>
{:else}
  {#each offen as k (k.id)}
    <div class="karte offen">
      <strong>{k.name || "(ohne Name)"}</strong><br />
      <span class="hinweis">{k.email} · registriert {datum(k.created)}</span>
      <div class="knoepfe">
        <button class="knopf primaer" onclick={() => setzen(k, { freigegeben: true, rolle: "verkauf" })}>✓ als Verkauf</button>
        <button class="knopf primaer" onclick={() => setzen(k, { freigegeben: true, rolle: "fahrer" })}>✓ als Fahrer</button>
        <button class="knopf gefahr klein" aria-label="Ablehnen" title="Ablehnen" onclick={() => ablehnen(k)}>✕</button>
      </div>
    </div>
  {/each}
{/if}

<h2>Freigegebene Konten <span class="hinweis">({aktiv.length})</span></h2>
{#each aktiv as k (k.id)}
  {@const ich = k.id === $benutzer?.id}
  <div class="karte">
    <strong>{k.name || k.email}</strong>{#if ich}<span class="hinweis"> (du)</span>{/if}<br />
    <span class="hinweis">{[k.name ? k.email : "", k.fahrer ? "Fahrer: " + (fahrerName.get(k.fahrer) ?? "?") : ""].filter(Boolean).join(" · ")}</span>
    <div class="knoepfe">
      <select
        aria-label="Rolle von {k.name || k.email}"
        value={k.rolle}
        disabled={ich}
        onchange={(e) => setzen(k, { rolle: (e.currentTarget as HTMLSelectElement).value })}
      >
        <option value="verkauf">Verkauf</option>
        <option value="fahrer">Fahrer</option>
        <option value="admin">Admin</option>
      </select>
      <label class="schalter">
        <input type="checkbox" checked={k.kassengeraet} disabled={ich} onchange={(e) => setzen(k, { kassengeraet: (e.currentTarget as HTMLInputElement).checked })} />
        Kassengerät
      </label>
      {#if !ich}<button class="knopf gefahr" onclick={() => sperren(k)}>Sperren</button>{/if}
    </div>
  </div>
{/each}

<button class="knopf" onclick={laden} disabled={laedt}>↻ Aktualisieren</button>
<p class="hinweis">
  Neue Mitarbeiter registrieren sich selbst über „Jetzt registrieren“ auf der Anmeldeseite. Passwort vergessen: im
  <a href="/_/" target="_blank" rel="noopener">Admin-Dashboard</a> unter „users“ ein neues setzen.
</p>

<style>
  .offen {
    border-color: var(--orange);
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  .knoepfe .primaer {
    flex: 1;
  }
  .klein {
    flex: 0 0 48px;
  }
  select {
    min-height: 44px;
    padding: 0 0.6rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    background: #fff;
  }
  .schalter {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 44px;
  }
  .schalter input {
    width: 22px;
    height: 22px;
  }
</style>
