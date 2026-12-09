<script lang="ts">
  import { anmelden } from "../lib/verbindung";
  import { fehlertext } from "../lib/pb";

  let email = $state("");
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

<div class="login">
  <div class="logo">🌲</div>
  <h1>Weihnachtsbaum-App</h1>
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
  <p class="hinweis">Zugangsdaten bekommst du vom Admin.</p>
</div>

<style>
  .login {
    max-width: 420px;
    margin: 0 auto;
    padding: 3rem 1rem;
    text-align: center;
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
