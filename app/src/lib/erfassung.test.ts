import { describe, expect, test } from "vitest";
import type { Saison } from "./db";
import {
  vorlaeufigePosition,
  bekannteOrte,
  ortNormalisieren,
  plzImOrt,
  strassenImOrt,
  adresseBilden,
  alsVerkauf,
  baumnummerVorschlag,
  leererEntwurf,
  pruefeEntwurf,
  stammkundeAnzeige,
  suche,
  sumupLink,
  sumupRueckmeldung,
  unterschiede,
  type Entwurf,
} from "./erfassung";

const saison: Saison = {
  id: "s1",
  jahr: 2026,
  aktiv: true,
  startbestand: 300,
  baumnr_max: 270,
  preis_min: 1,
  preis_max: 100,
  plz: "58791",
  ort: "Werdohl",
};

const lieferung = (x: Partial<Entwurf> = {}): Entwurf => ({
  ...leererEntwurf("abc"),
  lieferung: true,
  baum_nr: 12,
  name: "Meier",
  adresse: "Hauptstraße 3, 58791 Werdohl",
  preis: 39,
  bezahlart: "bar",
  geld_erhalten: 40,
  bezahlt: true,
  ...x,
});

describe("Adresse und Anzeige", () => {
  test("Adresse wie in AppSheet", () => {
    expect(adresseBilden("Hauptstraße", "3a", "58791", "Werdohl")).toBe("Hauptstraße 3a, 58791 Werdohl");
  });
  test("Stammkunde: Name – Straße", () => {
    expect(stammkundeAnzeige({ id: "1", name: "Meier", adresse: "Hauptstraße 3, 58791 Werdohl" })).toBe("Meier – Hauptstraße 3");
  });
  test("Suche: ab 2 Zeichen, Wortanfang zuerst", () => {
    const l = ["Kleinmeier", "Meier", "Müller"];
    expect(suche(l, "m", (x) => x)).toEqual([]);
    expect(suche(l, "mei", (x) => x)).toEqual(["Meier", "Kleinmeier"]);
  });
});

describe("Baumnummer", () => {
  test("kleinste freie aus dem Vorrat", () => {
    expect(baumnummerVorschlag([7, 5, 6], new Set([5]), 270)).toEqual({ nummer: 6, vorlaeufig: false });
  });
  test("ohne Vorrat: höchste + 1, vorläufig", () => {
    expect(baumnummerVorschlag([], new Set([3, 9]), 270)).toEqual({ nummer: 10, vorlaeufig: true });
  });
  test("Obergrenze erreicht: keine Nummer", () => {
    expect(baumnummerVorschlag([], new Set([270]), 270).nummer).toBe(0);
  });
});

describe("Prüfung vor dem Speichern", () => {
  test("gültige Lieferung", () => {
    expect(pruefeEntwurf(lieferung(), saison, new Set())).toEqual([]);
  });
  test("Lieferung nicht gewählt", () => {
    expect(pruefeEntwurf(leererEntwurf("x"), saison, new Set()).length).toBeGreaterThan(0);
  });
  test("vergebene Baumnummer", () => {
    expect(pruefeEntwurf(lieferung(), saison, new Set([12]))).toContain("Baumnummer 12 ist schon vergeben.");
  });
  test("Bar: zu wenig Geld und nicht bestätigt", () => {
    const f = pruefeEntwurf(lieferung({ geld_erhalten: 20, bezahlt: false }), saison, new Set());
    expect(f).toContain("Erhaltenes Geld ist weniger als der Preis.");
    expect(f).toContain("Bitte „bezahlt“ bestätigen.");
  });
  test("Karte braucht kein Bargeld", () => {
    expect(pruefeEntwurf(lieferung({ bezahlart: "karte", geld_erhalten: 0, bezahlt: false }), saison, new Set())).toEqual([]);
  });
  test("Mitnahme braucht nur Preis", () => {
    const m = { ...leererEntwurf("m"), lieferung: false, preis: 30, bezahlart: "bar" as const, geld_erhalten: 50, bezahlt: true };
    expect(pruefeEntwurf(m, saison, new Set())).toEqual([]);
  });
  test("Bezahlart muss gewählt sein", () => {
    expect(pruefeEntwurf(lieferung({ bezahlart: "" }), saison, new Set())).toContain("Bitte Bezahlart wählen (Bar oder Karte).");
  });
  test("ungültige E-Mail", () => {
    expect(pruefeEntwurf(lieferung({ email: "kaputt" }), saison, new Set())).toContain("E-Mail-Adresse ist ungültig.");
  });
});

describe("Speichern", () => {
  test("Mitnahme: keine Lieferdaten", () => {
    const d = alsVerkauf({ ...lieferung(), lieferung: false }, "s1", "Kasse 1");
    expect(d.baum_nr).toBe(0);
    expect(d.adresse).toBe("");
    expect(d.geraet).toBe("Kasse 1");
  });
  test("Karte: kein Bargeld gespeichert", () => {
    expect(alsVerkauf(lieferung({ bezahlart: "karte" }), "s1", "").geld_erhalten).toBe(0);
  });
  test("Bearbeiten: nur Änderungen", () => {
    expect(unterschiede({ name: "A", preis: 30, notiz: "" }, { name: "A", preis: 35, notiz: "" })).toEqual({ preis: 35 });
  });
});

describe("SumUp", () => {
  test("Link enthält Betrag, Vorgang und Rücksprung", () => {
    const l = sumupLink({ betrag: 39, titel: "Baumverkauf-12", email: "a@b.de", affiliateKey: "KEY", vorgang: "abc", callback: "https://baum.example/sumup" });
    expect(l.startsWith("sumupmerchant://pay/1.0?")).toBe(true);
    const p = new URLSearchParams(l.split("?")[1]);
    expect(p.get("total")).toBe("39.00");
    expect(p.get("currency")).toBe("EUR");
    expect(p.get("foreign-tx-id")).toBe("abc");
    expect(p.get("callback")).toBe("https://baum.example/sumup");
    expect(p.get("receipt-email")).toBe("a@b.de");
  });
  test("Rückmeldung auswerten", () => {
    expect(sumupRueckmeldung("?smp-status=success&foreign-tx-id=abc")).toEqual({ erfolg: true, vorgang: "abc", meldung: "" });
    expect(sumupRueckmeldung("?smp-status=failed&smp-message=Abbruch&foreign-tx-id=abc")?.erfolg).toBe(false);
    expect(sumupRueckmeldung("?x=1")).toBeNull();
  });
});

describe("Orte und Straßen", () => {
  const strassen = [
    { id: "1", name: "Hauptstraße", ort: "Werdohl", plz: "58791" },
    { id: "2", name: "Altes Feld", ort: "" },
    { id: "3", name: "Hauptstraße", ort: "Neuenrade", plz: "58809" },
    { id: "4", name: "Erste Straße", ort: "Neuenrade", plz: "58809" },
  ];
  test("Vorschläge nur aus dem gewählten Ort (ohne Ort = Standardort)", () => {
    expect(strassenImOrt(strassen, "Werdohl", "Werdohl").map((s) => s.id)).toEqual(["1", "2"]);
    expect(strassenImOrt(strassen, "neuenrade", "Werdohl").map((s) => s.id)).toEqual(["3", "4"]);
    expect(strassenImOrt(strassen, "Altena", "Werdohl")).toEqual([]);
  });
  test("Orte, PLZ, Schreibweise", () => {
    expect(bekannteOrte(strassen, "Werdohl")).toEqual(["Neuenrade", "Werdohl"]);
    expect(plzImOrt(strassen, "Neuenrade")).toEqual(["58809"]);
    expect(ortNormalisieren("  neuenrade ")).toBe("Neuenrade");
    expect(ortNormalisieren("Bad Sassendorf")).toBe("Bad Sassendorf");
  });
});

describe("Vorläufige Kartenposition", () => {
  const strassen = [{ id: "s1", name: "Herbscheider Weg", ort: "Werdohl", lat: 51.26, lng: 7.78 }];
  const kunden = [{ id: "k1", name: "Meier", adresse: "Am Hagen 12, 58791 Werdohl", lat: 51.25, lng: 7.76 }];
  const basis = { lieferung: true, stammkunde: "", strasse: "", ort: "Werdohl" };
  test("Mitte der gewählten Straße", () => {
    expect(vorlaeufigePosition({ ...basis, strasse: "herbscheider weg", adresse: "Herbscheider Weg 4, 58791 Werdohl" }, strassen, kunden, "Werdohl")).toEqual({ lat: 51.26, lng: 7.78 });
  });
  test("Stammkunde mit gleicher Adresse", () => {
    expect(vorlaeufigePosition({ ...basis, stammkunde: "k1", adresse: "Am Hagen 12, 58791 Werdohl" }, strassen, kunden, "Werdohl")).toEqual({ lat: 51.25, lng: 7.76 });
  });
  test("Adresse von Hand geändert oder unbekannt: keine Schätzung", () => {
    expect(vorlaeufigePosition({ ...basis, strasse: "Herbscheider Weg", adresse: "Ganz woanders 1" }, strassen, kunden, "Werdohl")).toBeNull();
    expect(vorlaeufigePosition({ ...basis, lieferung: false, adresse: "x" }, strassen, kunden, "Werdohl")).toBeNull();
  });
});
