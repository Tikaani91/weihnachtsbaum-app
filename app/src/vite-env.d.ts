/// <reference types="svelte" />
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;

declare module "@regeln" {
  const regeln: {
    STATUS: string[];
    ROLLEN: string[];
    anfangsStatus(lieferung: boolean): "neu" | "geliefert";
    pruefeVerkauf(v: Record<string, unknown>, saison: Record<string, unknown>): string[];
    pruefeStatuswechsel(alt: string, neu: string, rolle: string): string | null;
    pruefeFahrerAenderung(alt: string[], neu: string[], neuStatus: string, rolle: string): string | null;
    pruefeProfilAenderung(alt: Record<string, unknown>, neu: Record<string, unknown>, istAdmin: boolean): string | null;
    folgeAenderungen(altStatus: string, neuStatus: string, aktuell: Record<string, unknown>, jetzt: unknown): Record<string, unknown>;
    wechselgeld(geldErhalten: number, preis: number): number;
    vorschlagGeldErhalten(preis: number): number;
  };
  export default regeln;
}
