<script lang="ts">
  import { anmelden, registrieren } from "../lib/verbindung";
  import { fehlertext, pb } from "../lib/pb";

  let { erneut = false }: { erneut?: boolean } = $props();

  let modus = $state<"anmelden" | "registrieren">("anmelden");
  let name = $state("");
  let email = $state(pb.authStore.record?.email ?? "");
  let passwort = $state("");
  let passwort2 = $state("");
  let fehler = $state("");
  let laeuft = $state(false);

  async function absenden(e: SubmitEvent) {
    e.preventDefault();
    fehler = "";
    if (modus === "registrieren") {
      if (passwort.length < 8) return void (fehler = "Das Passwort braucht mindestens 8 Zeichen.");
      if (passwort !== passwort2) return void (fehler = "Die Passwörter stimmen nicht überein.");
    }
    laeuft = true;
    try {
      if (modus === "registrieren") await registrieren(name, email, passwort);
      else await anmelden(email.trim(), passwort);
    } catch (err) {
      if (!navigator.onLine) fehler = "Dafür wird Internet benötigt.";
      else if (modus === "registrieren") fehler = "Registrierung fehlgeschlagen: " + fehlertext(err);
      else fehler = "Anmeldung fehlgeschlagen: " + fehlertext(err);
    } finally {
      laeuft = false;
    }
  }
</script>

<div class="login" class:erneut>
  {#if erneut}
    <h2>Anmeldung abgelaufen</h2>
    <p class="hinweis">Bitte neu anmelden. Deine noch nicht gesendeten Eingaben bleiben erhalten und werden danach übertragen.</p>
  {:else}
    <div class="logo">🌲</div>
    <h1>Weihnachtsbaum-App</h1>
  {/if}
  <form onsubmit={absenden} class="karte">
    {#if modus === "registrieren"}
      <div class="feld">
        <label for="name">Dein Name</label>
        <input id="name" type="text" autocomplete="name" bind:value={name} required minlength="2" />
      </div>
    {/if}
    <div class="feld">
      <label for="email">E-Mail</label>
      <input id="email" type="email" autocomplete="username" bind:value={email} required />
    </div>
    <div class="feld">
      <label for="passwort">Passwort</label>
      <input
        id="passwort"
        type="password"
        autocomplete={modus === "registrieren" ? "new-password" : "current-password"}
        bind:value={passwort}
        required
      />
    </div>
    {#if modus === "registrieren"}
      <div class="feld">
        <label for="passwort2">Passwort wiederholen</label>
        <input id="passwort2" type="password" autocomplete="new-password" bind:value={passwort2} required />
      </div>
    {/if}
    {#if fehler}<p class="fehler">{fehler}</p>{/if}
    <button class="knopf primaer breit" type="submit" disabled={laeuft}>
      {#if laeuft}Bitte warten …{:else if modus === "registrieren"}Konto anlegen{:else}Anmelden{/if}
    </button>
  </form>
  {#if !erneut}
    {#if modus === "anmelden"}
      <p>Noch kein Konto? <button class="link" onclick={() => ((modus = "registrieren"), (fehler = ""))}>Jetzt registrieren</button></p>
    {:else}
      <p class="hinweis">Nach der Registrierung muss ein Admin dein Konto freigeben.</p>
      <p>Schon ein Konto? <button class="link" onclick={() => ((modus = "anmelden"), (fehler = ""))}>Anmelden</button></p>
    {/if}
  {/if}
</div>

<style>
  .login {
    max-width: 420px;
    margin: 0 auto;
    padding: 3rem 1rem;
    text-align: center;
  }
  .erneut {
    padding: 0;
    text-align: left;
  }
  .logo {
    font-size: 4rem;
  }
  form {
    text-align: left;
  }
  .breit {
    width: 100%;
  }
  .link {
    background: none;
    border: none;
    padding: 0.5rem 0;
    color: var(--gruen);
    font-weight: 700;
    text-decoration: underline;
  }
</style>
