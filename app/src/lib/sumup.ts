// Kartenzahlung über die SumUp-App.
// Ablauf: Formular wird als Entwurf gesichert -> SumUp-App öffnet sich mit dem Betrag ->
// nach der Zahlung ruft SumUp <app>/sumup?smp-status=…&foreign-tx-id=<Verkaufs-ID> auf.
// Auf iPhones landet dieser Rücksprung u. U. in Safari statt in der installierten App;
// darum lässt sich „Kartenzahlung erfolgreich“ im Formular immer auch von Hand bestätigen.
import { sumupRueckmeldung } from "./erfassung";

const SCHLUESSEL = "wb-sumup-rueckmeldung";

export interface Rueckmeldung {
  erfolg: boolean;
  vorgang: string;
  meldung: string;
}

/** Beim App-Start aufrufen: Rücksprung von SumUp merken und Adresse aufräumen. */
export function sumupRueckmeldungMerken(): void {
  if (!location.pathname.startsWith("/sumup")) return;
  const r = sumupRueckmeldung(location.search);
  if (r) localStorage.setItem(SCHLUESSEL, JSON.stringify(r));
  history.replaceState(null, "", "/#/erfassen");
}

/** Gemerkte Rückmeldung für diesen Vorgang abholen (einmalig). */
export function sumupRueckmeldungHolen(vorgang: string): Rueckmeldung | null {
  const roh = localStorage.getItem(SCHLUESSEL);
  if (!roh) return null;
  const r = JSON.parse(roh) as Rueckmeldung;
  if (r.vorgang !== vorgang) return null;
  localStorage.removeItem(SCHLUESSEL);
  return r;
}

export function sumupCallbackUrl(): string {
  return location.origin + "/sumup";
}
