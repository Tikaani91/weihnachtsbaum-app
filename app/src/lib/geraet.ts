// Einstellungen, die nur für dieses Gerät gelten (bleiben auch nach Abmelden erhalten).
import { writable } from "svelte/store";

export interface GeraetEinstellungen {
  name: string; // z. B. "Kasse 1" – hilft beim Nachvollziehen, wo erfasst wurde
  sumup: boolean; // SumUp-App installiert -> Kartenzahlung anbieten
}

const SCHLUESSEL = "wb-geraet";

function laden(): GeraetEinstellungen {
  try {
    return { name: "", sumup: false, ...JSON.parse(localStorage.getItem(SCHLUESSEL) || "{}") };
  } catch {
    return { name: "", sumup: false };
  }
}

export const geraet = writable<GeraetEinstellungen>(laden());
geraet.subscribe((g) => localStorage.setItem(SCHLUESSEL, JSON.stringify(g)));
