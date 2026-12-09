<script lang="ts">
  import { anmelden } from "../lib/verbindung";
  import { fehlertext, pb } from "../lib/pb";

  let { erneut = false }: { erneut?: boolean } = $props();

  let email = $state(pb.authStore.record?.email ?? "");
  let passwort = $state("");
  let fehler = $state("");
  let laeuft = $state(false);

  async function absenden(e: SubmitEvent) {
    e.preventDefault();
    fehler = "";
    laeuft = true;
    try {
      await anmelden(email.trim(), passwort);
    } catch (err) {
      fehler = navigator.onLine ? "Anmeldung fehlgeschlagen: " + fehlertext(err) : "Für die Anmeldung wird Internet benötigt.";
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
    <div class="feld">
      <label for="email">E-Mail</label>
      <input id="email" type="email" autocomplete="username" bind:value={email} required />
    </div>
    <div class="feld">
      <label for="passwort">Passwort</label>
      <input id="passwort" type="password" autocomplete="current-password" bind:value={passwort} required />
    </div>
    {#if fehler}<p class="fehler">{fehler}</p>{/if}
    <button class="knopf primaer breit" type="submit" disabled={laeuft}>
      {laeuft ? "Anmelden …" : "Anmelden"}
    </button>
  </form>
  {#if !erneut}<p class="hinweis">Zugangsdaten bekommst du vom Admin.</p>{/if}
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
</style>
