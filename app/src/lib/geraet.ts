// Einstellungen, die nur für dieses Gerät gelten (bleiben auch nach Abmelden erhalten).
import { writable } from "svelte/store";
import { standardNavi, type NaviApp } from "./auslieferung";

export interface GeraetEinstellungen {
  name: string; // z. B. "Kasse 1" – hilft beim Nachvollziehen, wo erfasst wurde
  sumup: boolean; // SumUp-App installiert -> Kartenzahlung anbieten
  navi: NaviApp; // welche Navigations-App beim Tippen auf „Navigation“ öffnet
}

const SCHLUESSEL = "wb-geraet";

function standard(): GeraetEinstellungen {
  return { name: "", sumup: false, navi: standardNavi(navigator.userAgent) };
}

function laden(): GeraetEinstellungen {
  try {
    return { ...standard(), ...JSON.parse(localStorage.getItem(SCHLUESSEL) || "{}") };
  } catch {
    return standard();
  }
}

export const geraet = writable<GeraetEinstellungen>(laden());
geraet.subscribe((g) => localStorage.setItem(SCHLUESSEL, JSON.stringify(g)));
