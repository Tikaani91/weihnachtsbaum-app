// Verbindung zum PocketBase-Server. Die App wird vom selben Server ausgeliefert,
// daher reicht die eigene Adresse (im Entwicklungsbetrieb leitet Vite /api weiter).
import PocketBase, { ClientResponseError } from "pocketbase";

export const pb = new PocketBase(
  (globalThis as { __wbPbUrl?: string }).__wbPbUrl ||
    import.meta.env.VITE_PB_URL ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost")
);
pb.autoCancellation(false);

/** true, wenn der Fehler „kein Netz / Server nicht erreichbar“ bedeutet (dann später erneut versuchen). */
export function istNetzfehler(err: unknown): boolean {
  if (err instanceof ClientResponseError) return err.status === 0 || err.status >= 500;
  return err instanceof TypeError; // fetch-Fehler
}

/** Lesbare Fehlermeldung aus einer Server-Antwort. */
export function fehlertext(err: unknown): string {
  if (err instanceof ClientResponseError) {
    const felder = err.response?.data as Record<string, { message?: string }> | undefined;
    const details = felder
      ? Object.entries(felder)
          .map(([k, v]) => `${k}: ${v?.message ?? ""}`)
          .join(", ")
      : "";
    return [err.response?.message || err.message, details].filter(Boolean).join(" – ");
  }
  return err instanceof Error ? err.message : String(err);
}

/** Neue Datensatz-ID im PocketBase-Format (15 Zeichen a–z, 0–9), auf dem Gerät erzeugt. */
export function neueId(): string {
  const zeichen = "abcdefghijklmnopqrstuvwxyz0123456789";
  const zufall = new Uint8Array(15);
  crypto.getRandomValues(zufall);
  let id = "";
  for (const b of zufall) id += zeichen[b % zeichen.length];
  return id;
}
