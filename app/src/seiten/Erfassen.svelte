<script lang="ts">
  // Verkauf erfassen (ohne id) oder bearbeiten (mit id) – Anforderungen F-VK-01 … F-VK-14.
  import { onMount } from "svelte";
  import { liveQuery } from "dexie";
  import { db, type Basis, type Verkauf } from "../lib/db";
  import { aktiveSaison } from "../lib/daten";
  import { anlegen, aendern } from "../lib/sync";
  import { neueId } from "../lib/pb";
  import { geraet } from "../lib/geraet";
  import { benutzer } from "../lib/verbindung";
  import type { Status } from "../lib/db";
  import { gehe } from "../lib/navigation";
  import { auffuellen, belegteNummern, verbrauchen, vorrat } from "../lib/baumnummern";
  import { sumupCallbackUrl, sumupRueckmeldungHolen } from "../lib/sumup";
  import { strassenLaden } from "../lib/osm";
  import {
    NOTIZ_VORSCHLAEGE,
    adresseBilden,
    bekannteOrte,
    ortNormalisieren,
    plzImOrt,
    strassenImOrt,
    vorlaeufigePosition,
    alsVerkauf,
    baumnummerVorschlag,
    entwurfAus,
    geldVorschlag,
    leererEntwurf,
    pruefeEntwurf,
    stammkundeAnzeige,
    suche,
    sumupLink,
    unterschiede,
    wechselgeld,
    type Entwurf,
  } from "../lib/erfassung";

  let { id = "" }: { id?: string } = $props();
  const bearbeiten = $derived(!!id);
  const ENTWURF = "wb-entwurf";

  let e = $state<Entwurf>(leererEntwurf(neueId()));
  let original: Verkauf | undefined = $state();
  let geladen = $state(false);
  let fehler = $state<string[]>([]);
  let hinweis = $state("");
  let nummerVorlaeufig = $state(false);
  let geldManuell = $state(false);
  let belegt = $state(new Set<number>());
  let fertig = $state<{ baum_nr: number; wechselgeld: number; lieferung: boolean } | null>(null);
  let nameFokus = $state(false);
  let strasseSuche = $state("");
  let strasseGewaehlt = $state(false); // aus der Vorschlagsliste übernommen
  let status = $state<Status>("neu"); // nur Admin, nur beim Bearbeiten
  let ortHinweis = $state("");
  let ortLaedt = $state(false);

  const stammkunden = liveQuery(() => db.stammkunden.toArray());
  const strassen = liveQuery(() => db.strassen.toArray());
  const offeneBestellungen = liveQuery(async () => {
    const vergeben = new Set((await db.verkaeufe.toArray()).map((v) => v.online_bestellung).filter(Boolean));
    return (await db.online_bestellungen.toArray()).filter((b) => !vergeben.has(b.id));
  });

  const nameTreffer = $derived(
    nameFokus && !e.stammkunde ? suche($stammkunden ?? [], e.name, (k: Basis) => stammkundeAnzeige(k)) : []
  );
  const standardOrt = $derived($aktiveSaison?.ort ?? "");
  const strassenDesOrts = $derived(strassenImOrt($strassen ?? [], e.ort, standardOrt));
  const orte = $derived(bekannteOrte($strassen ?? [], standardOrt));
  const plzVorschlaege = $derived(plzImOrt($strassen ?? [], e.ort));
  const strassenTreffer = $derived(
    strasseGewaehlt
      ? []
      : suche(strassenDesOrts, strasseSuche, (s: Basis) => String(s.name)).filter((s) => String(s.name) !== strasseSuche.trim())
  );
  const zeigeBezahlung = $derived(e.lieferung === false || (e.lieferung === true && !!e.adresse.trim()));
  const wg = $derived(wechselgeld(e.geld_erhalten, e.preis));
  const sumupKey = $derived($aktiveSaison?.sumup_affiliate_key ?? "");
  const istAdmin = $derived($benutzer?.rolle === "admin");

  onMount(async () => {
    if (bearbeiten) {
      original = await db.verkaeufe.get(id);
      if (original) {
        e = entwurfAus(original);
        status = original.status;
      }
      geldManuell = true;
    } else {
      const roh = localStorage.getItem(ENTWURF);
      if (roh) e = { ...leererEntwurf(neueId()), ...JSON.parse(roh) };
      if (!$geraet.sumup) e.bezahlart = "bar";
      const r = sumupRueckmeldungHolen(e.id);
      if (r) {
        e.bezahlart = "karte";
        e.bezahlt = r.erfolg;
        hinweis = r.erfolg ? "✅ SumUp: Zahlung erfolgreich." : `❌ SumUp: Zahlung fehlgeschlagen. ${r.meldung}`;
      }
    }
    geladen = true;
  });

  // Entwurf sichern (übersteht App-Wechsel zu SumUp und versehentliches Schließen)
  $effect(() => {
    const kopie = JSON.stringify(e);
    if (geladen && !bearbeiten && !fertig) localStorage.setItem(ENTWURF, kopie);
  });

  // Belegte Baumnummern + Vorrat aktuell halten
  $effect(() => {
    const s = $aktiveSaison;
    if (!s) return;
    void (async () => {
      const b = await belegteNummern(s.id);
      if (original?.baum_nr) b.delete(original.baum_nr);
      belegt = b;
      if (!bearbeiten) await auffuellen(s.id, $geraet.name);
    })();
  });

  // Baumnummer vorschlagen, sobald "Lieferung" gewählt ist
  $effect(() => {
    const s = $aktiveSaison;
    if (!s || !geladen || bearbeiten || e.lieferung !== true || e.baum_nr) return;
    void (async () => {
      const v = baumnummerVorschlag(await vorrat(s.id), belegt, s.baumnr_max || 270);
      if (!e.baum_nr) {
        e.baum_nr = v.nummer;
        nummerVorlaeufig = v.vorlaeufig;
      }
    })();
  });

  // Ort/PLZ vorbelegen: Standard ist der Ort der Saison (z. B. Werdohl)
  $effect(() => {
    const s = $aktiveSaison;
    if (geladen && s && e.lieferung === true && !e.ort && !e.stammkunde && !e.online_bestellung) {
      e.ort = s.ort ?? "";
      e.plz = s.plz ?? "";
    }
  });

  // Adresse aus Straße + Hausnummer + PLZ + Ort bilden
  $effect(() => {
    if (e.strasse && e.hausnummer.trim()) e.adresse = adresseBilden(e.strasse, e.hausnummer, e.plz, e.ort);
  });

  /** Ort wurde geändert (Feld verlassen/Enter): PLZ setzen, Straßen des Ortes bei Bedarf nachladen. */
  async function ortGeaendert() {
    const ort = ortNormalisieren(e.ort);
    e.ort = ort;
    ortHinweis = "";
    strasseGewaehlt = false;
    if (!ort) return;
    const istStandard = ort.toLowerCase() === standardOrt.toLowerCase();
    const bekannt = plzImOrt($strassen ?? [], ort);
    if (istStandard) e.plz = $aktiveSaison?.plz ?? e.plz;
    else if (bekannt.length === 1) e.plz = bekannt[0];
    else if (bekannt.length === 0) e.plz = "";
    await strassenNachladen(ort);
  }

  // Für welche Orte in dieser Sitzung schon automatisch geladen wurde (nicht dauernd neu versuchen)
  const versucht = new Set<string>();

  /** Straßen eines Ortes aus OpenStreetMap holen, falls das Verzeichnis für den Ort leer ist. */
  async function strassenNachladen(ort: string, erzwingen = false) {
    if (!ort || ortLaedt) return;
    if (!erzwingen && strassenImOrt($strassen ?? [], ort, standardOrt).length > 0) return; // schon im Verzeichnis
    versucht.add(ort.toLowerCase());
    if (!navigator.onLine) {
      ortHinweis = `Ohne Internet keine Straßenvorschläge für ${ort} – Straße einfach eintippen.`;
      return;
    }
    ortLaedt = true;
    ortHinweis = `Lade Straßen von ${ort} … (dauert ein paar Sekunden)`;
    try {
      const { strassen: gefunden, plz } = await strassenLaden(ort);
      if (gefunden.length === 0) {
        ortHinweis = `Für „${ort}“ keine Straßen gefunden – Schreibweise prüfen oder Straße einfach eintippen.`;
        return;
      }
      const istStandard = ort.toLowerCase() === standardOrt.toLowerCase();
      const ortPlz = istStandard ? ($aktiveSaison?.plz ?? "") : plz.length === 1 ? plz[0] : "";
      const vorhanden = new Set(strassenImOrt($strassen ?? [], ort, standardOrt).map((x) => String(x.name).toLowerCase()));
      const neu = gefunden.filter((st) => !vorhanden.has(st.name.toLowerCase()));
      for (const st of neu) {
        await anlegen("strassen", { name: st.name, stadtteil: "", plz: ortPlz, ort, lat: st.lat, lng: st.lng });
      }
      if (e.ort === ort && !e.plz) e.plz = ortPlz || plz[0] || "";
      ortHinweis =
        `✓ ${gefunden.length} Straßen von ${ort} geladen – jetzt einfach die Straße eintippen.` +
        (!istStandard && plz.length > 1 ? " Mehrere Postleitzahlen – bitte PLZ prüfen." : "");
    } catch (err) {
      ortHinweis = (err instanceof Error ? err.message : String(err)) + " Straße einfach eintippen.";
    } finally {
      ortLaedt = false;
    }
  }

  // Automatisch nachladen, sobald für den gewählten Ort keine Straßen im Verzeichnis sind
  // (gilt auch für den vorausgewählten Standardort, z. B. Werdohl)
  $effect(() => {
    const ort = e.ort;
    const liste = $strassen;
    if (!geladen || e.lieferung !== true || !ort || !liste || ortLaedt) return;
    if (e.stammkunde || e.online_bestellung || versucht.has(ort.toLowerCase())) return;
    if (strassenImOrt(liste, ort, standardOrt).length === 0) void strassenNachladen(ort);
  });


  // "Geld erhalten" vorschlagen (Preis auf 10 € aufgerundet), solange nicht von Hand geändert
  $effect(() => {
    const p = e.preis;
    if (!geldManuell) e.geld_erhalten = geldVorschlag(p);
  });

  function lieferungWaehlen(ja: boolean) {
    e.lieferung = ja;
    if (!ja) {
      e.baum_nr = 0;
      nummerVorlaeufig = false;
    }
  }

  function stammkundeWaehlen(k: Basis) {
    e.name = String(k.name ?? "");
    e.adresse = String(k.adresse ?? "");
    e.notiz = String(k.notiz ?? "");
    e.email = String(k.email ?? "");
    e.stammkunde = k.id;
    e.strasse = "";
    e.hausnummer = "";
    nameFokus = false;
  }

  function bestellungWaehlen(b: Basis) {
    e.name = String(b.name ?? "");
    e.adresse = String(b.adresse ?? "");
    e.email = String(b.email ?? "");
    e.online_bestellung = b.id;
    e.stammkunde = "";
  }

  function strasseWaehlen(s: Basis) {
    e.strasse = String(s.name);
    strasseSuche = e.strasse;
    strasseGewaehlt = true;
  }

  // Straße darf auch frei eingetippt werden (z. B. wenn sie nicht im Verzeichnis steht)
  function strasseGetippt() {
    strasseGewaehlt = false;
    e.strasse = strasseSuche.trim();
  }

  function geldAendern(delta: number) {
    geldManuell = true;
    e.geld_erhalten = Math.max(0, (e.geld_erhalten || 0) + delta);
  }

  function mitSumupBezahlen() {
    const link = sumupLink({
      betrag: e.preis,
      titel: `Baumverkauf-${e.baum_nr || e.id}`,
      email: e.email,
      affiliateKey: sumupKey,
      vorgang: e.id,
      callback: sumupCallbackUrl(),
    });
    location.href = link;
  }

  async function speichern() {
    const s = $aktiveSaison;
    fehler = pruefeEntwurf(e, s, belegt);
    if (fehler.length || !s) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const daten = alsVerkauf(e, s.id, $geraet.name);
    const pos = vorlaeufigePosition(e, $strassen ?? [], $stammkunden ?? [], standardOrt);
    if (bearbeiten && original) {
      const diff = unterschiede(original as unknown as Record<string, unknown>, daten);
      if (diff.adresse !== undefined && pos) Object.assign(diff, pos); // neue Adresse: sofort grob auf die Karte
      if (istAdmin && status !== original.status) diff.status = status;
      if (Object.keys(diff).length) await aendern("verkaeufe", id, diff);
      history.back();
      return;
    }
    await anlegen("verkaeufe", { ...daten, ...(pos ?? {}), zeit_neu: new Date().toISOString() }, e.id);
    if (e.lieferung && e.baum_nr) await verbrauchen(s.id, e.baum_nr);
    if (e.lieferung && e.alsStammkunde && !e.stammkunde) {
      await anlegen("stammkunden", { name: e.name.trim(), adresse: e.adresse.trim(), email: e.email.trim(), notiz: e.notiz.trim() });
    }
    localStorage.removeItem(ENTWURF);
    fertig = { baum_nr: e.lieferung ? e.baum_nr : 0, wechselgeld: e.bezahlart === "bar" ? wg : 0, lieferung: !!e.lieferung };
    void auffuellen(s.id, $geraet.name);
  }

  function naechster() {
    fertig = null;
    fehler = [];
    hinweis = "";
    geldManuell = false;
    nummerVorlaeufig = false;
    strasseSuche = "";
    strasseGewaehlt = false;
    ortHinweis = "";
    e = leererEntwurf(neueId());
    if (!$geraet.sumup) e.bezahlart = "bar";
    window.scrollTo({ top: 0 });
  }

  function verwerfen() {
    if (!confirm("Eingaben verwerfen?")) return;
    localStorage.removeItem(ENTWURF);
    naechster();
  }

  const euro = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
</script>

<div class="seite">
  {#if fertig}
    <div class="karte fertig">
      <div class="haken">✅</div>
      <h1>Gespeichert</h1>
      {#if fertig.lieferung}
        <p>Baumnummer</p>
        <div class="riesig">{fertig.baum_nr}</div>
        <p class="hinweis">Bitte die Nummer an den Baum schreiben.</p>
      {:else}
        <p>Mitnahme</p>
      {/if}
      {#if fertig.wechselgeld > 0}
        <p>Wechselgeld</p>
        <div class="riesig">{euro(fertig.wechselgeld)}</div>
      {/if}
      <button class="knopf primaer breit" onclick={naechster}>Nächster Verkauf</button>
    </div>
  {:else if bearbeiten && geladen && !original}
    <div class="karte">Dieser Verkauf ist auf dem Gerät nicht (mehr) vorhanden.</div>
  {:else}
    <h1>{bearbeiten ? "Verkauf bearbeiten" : "Baum erfassen"}</h1>

    {#if hinweis}<div class="karte">{hinweis}</div>{/if}
    {#if fehler.length}
      <div class="karte fehlerbox">
        {#each fehler as f (f)}<div>• {f}</div>{/each}
      </div>
    {/if}

    <!-- 1) Lieferung? -->
    <div class="feld">
      <span class="beschriftung">Lieferung?</span>
      <div class="umschalter">
        <button class="knopf gross" class:primaer={e.lieferung === true} onclick={() => lieferungWaehlen(true)}>JA</button>
        <button class="knopf gross" class:primaer={e.lieferung === false} onclick={() => lieferungWaehlen(false)}>NEIN</button>
      </div>
    </div>

    {#if e.lieferung === true}
      <!-- 2) Baumnummer -->
      <div class="feld">
        <label for="nr">Baumnummer</label>
        <input id="nr" class="nummer" type="number" inputmode="numeric" min="1" max={$aktiveSaison?.baumnr_max ?? 270} bind:value={() => e.baum_nr || null, (v) => (e.baum_nr = Number(v) || 0)} />
        {#if nummerVorlaeufig}
          <span class="hinweis">⚠️ Ohne Netz vergeben – die Nummer wird beim Abgleich geprüft.</span>
        {/if}
      </div>

      <!-- Online-Bestellungen -->
      {#if !bearbeiten && !e.online_bestellung && ($offeneBestellungen?.length ?? 0) > 0}
        <details class="karte">
          <summary>Online-Bestellung übernehmen ({$offeneBestellungen?.length})</summary>
          {#each $offeneBestellungen ?? [] as b (b.id)}
            <button class="vorschlag" onclick={() => bestellungWaehlen(b)}>
              <strong>{b.name}</strong><br /><span class="hinweis">{b.adresse}</span>
            </button>
          {/each}
        </details>
      {/if}
      {#if e.online_bestellung}
        <p class="hinweis">
          Aus Online-Bestellung übernommen.
          <button class="link" onclick={() => (e.online_bestellung = "")}>Verknüpfung lösen</button>
        </p>
      {/if}

      <!-- 3) Name mit Stammkunden-Vorschlägen -->
      <div class="feld">
        <label for="name">Nachname (Kunde)</label>
        <input
          id="name"
          type="text"
          autocomplete="off"
          bind:value={e.name}
          oninput={() => (e.stammkunde = "")}
          onfocus={() => (nameFokus = true)}
        />
        {#each nameTreffer as k (k.id)}
          <button class="vorschlag" onclick={() => stammkundeWaehlen(k)}>⭐ {stammkundeAnzeige(k)}</button>
        {/each}
        {#if e.stammkunde}<span class="hinweis">⭐ Stammkunde</span>{/if}
      </div>

      {#if e.name.trim()}
        <!-- 4) Adresse -->
        {#if !e.stammkunde && !e.online_bestellung}
          <div class="zeile2">
            <div class="feld breit2">
              <label for="ort">Ort</label>
              <input
                id="ort"
                type="text"
                autocomplete="off"
                list="orte-liste"
                bind:value={e.ort}
                onchange={ortGeaendert}
                onkeydown={(ev) => ev.key === "Enter" && (ev.currentTarget as HTMLInputElement).blur()}
              />
              <datalist id="orte-liste">
                {#each orte as o (o)}<option value={o}></option>{/each}
              </datalist>
            </div>
            <div class="feld schmal">
              <label for="plz">PLZ</label>
              <input id="plz" type="text" inputmode="numeric" maxlength="5" list="plz-liste" bind:value={e.plz} />
              <datalist id="plz-liste">
                {#each plzVorschlaege as p (p)}<option value={p}></option>{/each}
              </datalist>
            </div>
          </div>
          {#if ortHinweis}<p class="hinweis">{ortHinweis}</p>{/if}
          {#if !ortLaedt && e.ort && strassenDesOrts.length === 0}
            <button class="knopf breit" onclick={() => strassenNachladen(e.ort, true)}>🗺️ Straßen von {e.ort} laden</button>
          {/if}
          <div class="zeile2">
            <div class="feld breit2">
              <label for="strasse">Straße{#if e.ort}{" in " + e.ort}{/if}</label>
              <input id="strasse" type="text" autocomplete="off" bind:value={strasseSuche} oninput={strasseGetippt} placeholder="tippen oder suchen" />
              {#each strassenTreffer as s (s.id)}
                <button class="vorschlag" onclick={() => strasseWaehlen(s)}>{s.name}{#if s.stadtteil}<span class="hinweis"> · {s.stadtteil}</span>{/if}</button>
              {/each}
              {#if strassenDesOrts.length === 0 && strasseSuche.trim().length >= 2 && !ortLaedt}
                <span class="hinweis">Keine Straßen für {e.ort || "diesen Ort"} im Verzeichnis – einfach weiter tippen.</span>
              {/if}
            </div>
            <div class="feld schmal">
              <label for="hnr">Nr.</label>
              <input id="hnr" type="text" inputmode="text" maxlength="5" bind:value={e.hausnummer} />
            </div>
          </div>
        {/if}
        <div class="feld">
          <label for="adresse">Adresse (Straße Nr, PLZ Ort)</label>
          <input id="adresse" type="text" autocomplete="off" bind:value={e.adresse} />
        </div>

        {#if e.adresse.trim()}
          <!-- 5) Notiz / Abstellplatz -->
          <div class="feld">
            <label for="notiz">Notiz (Abstellplatz)</label>
            <div class="chips">
              {#each NOTIZ_VORSCHLAEGE as n (n)}
                <button class="chip" class:aktiv={e.notiz === n} onclick={() => (e.notiz = e.notiz === n ? "" : n)}>{n}</button>
              {/each}
            </div>
            <input id="notiz" type="text" bind:value={e.notiz} placeholder="oder eigener Text" />
          </div>

          <div class="feld">
            <label for="email">E-Mail für Lieferbestätigung</label>
            <input id="email" type="email" inputmode="email" autocomplete="off" bind:value={e.email} />
          </div>

          {#if !bearbeiten && !e.stammkunde}
            <label class="schalter"><input type="checkbox" bind:checked={e.alsStammkunde} /> Als Stammkunde speichern</label>
          {/if}
        {/if}
      {/if}
    {/if}

    {#if zeigeBezahlung}
      <!-- 6) Preis und Bezahlung -->
      <h2>Bezahlung</h2>
      <div class="feld">
        <label for="preis">Preis (€)</label>
        <input id="preis" class="nummer" type="number" inputmode="decimal" min="0" step="1" bind:value={() => e.preis || null, (v) => (e.preis = Number(v) || 0)} />
      </div>

      {#if $geraet.sumup}
        <div class="feld">
          <span class="beschriftung">Bezahlart</span>
          <div class="umschalter">
            <button class="knopf gross" class:primaer={e.bezahlart === "bar"} onclick={() => (e.bezahlart = "bar")}>💶 Bar</button>
            <button class="knopf gross" class:primaer={e.bezahlart === "karte"} onclick={() => (e.bezahlart = "karte")}>💳 Karte</button>
          </div>
        </div>
      {/if}

      {#if e.bezahlart === "bar"}
        <div class="feld">
          <label for="geld">Geld erhalten (€)</label>
          <div class="geldzeile">
            <button class="knopf" onclick={() => geldAendern(-5)}>−5</button>
            <input id="geld" class="nummer" type="number" inputmode="decimal" min="0" step="5" bind:value={() => e.geld_erhalten || null, (v) => (e.geld_erhalten = Number(v) || 0)} oninput={() => (geldManuell = true)} />
            <button class="knopf" onclick={() => geldAendern(5)}>+5</button>
          </div>
        </div>
        <div class="karte wechselgeld" class:negativ={wg < 0}>
          <span>Wechselgeld</span>
          <strong>{euro(wg)}</strong>
        </div>
        <label class="schalter gross-schalter"><input type="checkbox" bind:checked={e.bezahlt} /> bezahlt</label>
      {:else if e.bezahlart === "karte"}
        {#if sumupKey}
          <button class="knopf primaer breit" disabled={!e.preis} onclick={mitSumupBezahlen}>💳 Mit SumUp bezahlen ({euro(e.preis || 0)})</button>
        {:else}
          <p class="hinweis">SumUp-Key fehlt – ein Admin muss ihn in der Saison eintragen. Zahlung dann direkt in der SumUp-App.</p>
        {/if}
        <label class="schalter gross-schalter"><input type="checkbox" bind:checked={e.bezahlt} /> Kartenzahlung erfolgreich</label>
      {/if}
    {/if}

    {#if bearbeiten && istAdmin && e.lieferung}
      <div class="feld">
        <label for="status">Status (nur Admin)</label>
        <select id="status" bind:value={status}>
          <option value="neu">neu</option>
          <option value="verladen">verladen</option>
          <option value="geliefert">geliefert</option>
        </select>
      </div>
    {/if}

    <div class="aktionen">
      <button class="knopf primaer breit gross" onclick={speichern} disabled={e.lieferung === null}>
        {bearbeiten ? "Änderungen speichern" : "Speichern"}
      </button>
      {#if bearbeiten}
        <button class="knopf breit" onclick={() => history.back()}>Abbrechen</button>
      {:else if e.lieferung !== null}
        <button class="knopf breit" onclick={verwerfen}>Verwerfen</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .beschriftung {
    font-weight: 600;
    font-size: 0.9rem;
  }
  .umschalter {
    display: flex;
    gap: 0.5rem;
  }
  .umschalter .knopf {
    flex: 1;
  }
  .gross {
    min-height: 60px;
    font-size: 1.2rem;
  }
  .nummer {
    font-size: 1.6rem !important;
    font-weight: 700;
  }
  .vorschlag {
    display: block;
    width: 100%;
    text-align: left;
    padding: 0.8rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    background: var(--gruen-hell);
    margin-top: 0.3rem;
  }
  .zeile2 {
    display: flex;
    gap: 0.5rem;
  }
  .breit2 {
    flex: 3;
    min-width: 0;
  }
  .schmal {
    flex: 1;
    min-width: 0;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .chip {
    min-height: 44px;
    padding: 0 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--rand);
    background: #fff;
  }
  .chip.aktiv {
    background: var(--gruen);
    color: #fff;
    border-color: var(--gruen);
  }
  .geldzeile {
    display: flex;
    gap: 0.5rem;
  }
  .geldzeile input {
    flex: 1;
    min-width: 0;
  }
  .wechselgeld {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: var(--gruen-hell);
  }
  .wechselgeld strong {
    font-size: 2rem;
  }
  .wechselgeld.negativ strong {
    color: var(--rot);
  }
  .schalter {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 48px;
    margin-bottom: 0.5rem;
  }
  .schalter input {
    width: 24px;
    height: 24px;
  }
  .gross-schalter {
    font-size: 1.2rem;
    font-weight: 700;
  }
  .aktionen {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 1.5rem;
  }
  .breit {
    width: 100%;
  }
  .fehlerbox {
    border-color: var(--rot);
    color: var(--rot);
  }
  .fertig {
    text-align: center;
  }
  .haken {
    font-size: 3rem;
  }
  .riesig {
    font-size: 4rem;
    font-weight: 800;
    margin-bottom: 1rem;
  }
  .link {
    background: none;
    border: none;
    color: var(--gruen);
    text-decoration: underline;
    padding: 0;
  }
  summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    font-weight: 600;
  }
</style>
