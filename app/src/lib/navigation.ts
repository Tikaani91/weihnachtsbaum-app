// Einfache Navigation über den Teil nach "#" in der Adresse (funktioniert offline und ohne Server-Routen).
// Format: #/seite  oder  #/seite/<id>  (z. B. #/erfassen/abc123 = Verkauf bearbeiten)
import { readable } from "svelte/store";
import type { Rolle } from "./verbindung";

export type Seite = "neu" | "fahrt" | "erfassen" | "uebersicht" | "bestand" | "einstellungen";

export interface Menuepunkt {
  seite: Seite;
  titel: string;
  symbol: string;
}

const PUNKTE: Record<Seite, Menuepunkt> = {
  neu: { seite: "neu", titel: "Bäume neu", symbol: "🌲" },
  erfassen: { seite: "erfassen", titel: "Erfassen", symbol: "➕" },
  fahrt: { seite: "fahrt", titel: "Meine Fahrt", symbol: "🚚" },
  uebersicht: { seite: "uebersicht", titel: "Übersicht", symbol: "📋" },
  bestand: { seite: "bestand", titel: "Bestand", symbol: "📊" },
  einstellungen: { seite: "einstellungen", titel: "Einstellungen", symbol: "⚙️" },
};

/** Menü je Rolle (wie die Sichtbarkeiten in der AppSheet-App). */
export function menue(rolle: Rolle): Menuepunkt[] {
  const s: Seite[] =
    rolle === "fahrer"
      ? ["neu", "fahrt", "bestand", "einstellungen"]
      : rolle === "admin"
        ? ["neu", "erfassen", "fahrt", "uebersicht", "bestand", "einstellungen"]
        : ["neu", "erfassen", "bestand", "einstellungen"];
  return s.map((x) => PUNKTE[x]);
}

export interface Ort {
  seite: Seite;
  id: string;
}

function ausHash(): Ort {
  const [s, id = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { seite: (s in PUNKTE ? s : "neu") as Seite, id };
}

export const ort = readable<Ort>(ausHash(), (set) => {
  const f = () => set(ausHash());
  f(); // Adresse kann sich seit dem Laden geändert haben (z. B. Rücksprung von SumUp)
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
});

export function gehe(s: Seite, id = ""): void {
  location.hash = "/" + s + (id ? "/" + id : "");
}
