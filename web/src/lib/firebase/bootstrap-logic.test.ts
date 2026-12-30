import { describe, expect, it } from "vitest";
import { missingBootstrapFields, novabeautyAppFlagUpdate, shouldRunBootstrapForSession } from "./bootstrap-logic";

describe("missingBootstrapFields", () => {
  it("restituisce tutti i default se il documento non esiste", () => {
    expect(missingBootstrapFields(null, { a: 1, b: "x" })).toEqual({ a: 1, b: "x" });
  });

  it("non sovrascrive valori esistenti, inclusi false e stringhe vuote", () => {
    const existing = { onboardingCompleted: true, businessName: "Studio Sole", phone: "" };
    const defaults = { onboardingCompleted: false, businessName: "Beauty&Souls", phone: "", theme: "estetica" };
    expect(missingBootstrapFields(existing, defaults)).toEqual({ theme: "estetica" });
  });

  it("tratta undefined come mancante", () => {
    expect(missingBootstrapFields({ a: undefined }, { a: 1 })).toEqual({ a: 1 });
  });
});

describe("novabeautyAppFlagUpdate", () => {
  it("attiva il flag preservando gli altri flag Nova Core", () => {
    expect(novabeautyAppFlagUpdate({ apps: { novapromo: true } })).toEqual({
      apps: { novapromo: true, novabeauty: true }
    });
  });

  it("non scrive nulla se il flag e' gia' attivo", () => {
    expect(novabeautyAppFlagUpdate({ apps: { novabeauty: true } })).toBeNull();
  });

  it("gestisce documento o apps assenti", () => {
    expect(novabeautyAppFlagUpdate(null)).toEqual({ apps: { novabeauty: true } });
    expect(novabeautyAppFlagUpdate({})).toEqual({ apps: { novabeauty: true } });
  });
});

describe("shouldRunBootstrapForSession", () => {
  it("gira al ripristino di una sessione persistente gia' loggata", () => {
    expect(shouldRunBootstrapForSession("uid-fabio", null)).toBe(true);
  });
  it("non rigira per lo stesso uid gia' bootstrappato", () => {
    expect(shouldRunBootstrapForSession("uid-fabio", "uid-fabio")).toBe(false);
  });
  it("gira di nuovo se cambia account, mai senza utente", () => {
    expect(shouldRunBootstrapForSession("uid-altro", "uid-fabio")).toBe(true);
    expect(shouldRunBootstrapForSession(null, null)).toBe(false);
  });
});
