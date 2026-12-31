import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
  decideDesktopDelete,
  decideDesktopUpsert,
  desktopPublicConfig,
  DesktopSyncHttpError,
  isDesktopDataIdentical,
  isSafeDesktopId,
  parseBaseUpdatedAt,
  sanitizeDesktopData,
  serializeDesktopDocument,
  validateDesktopChangesBody,
  validateDesktopCreate
} from "./desktop-sync";

describe("desktop sync: whitelist e validazione", () => {
  it("tiene solo i campi in whitelist e ignora quelli gestiti dal server", () => {
    const sanitized = sanitizeDesktopData("clients", {
      name: "  Giulia ",
      surname: "Rossi",
      phone: "3331234567",
      ownerId: "altro-uid",
      syncId: "falso",
      createdAt: "2020-01-01T00:00:00.000Z",
      updatedAt: "2020-01-01T00:00:00.000Z",
      campoInventato: true,
      allergies: "Nichel"
    });
    expect(sanitized).toEqual({
      name: "Giulia",
      surname: "Rossi",
      phone: "3331234567",
      allergies: "Nichel"
    });
  });

  it("appuntamento: esclude i flag di completamento gestiti dal server", () => {
    const sanitized = sanitizeDesktopData("appointments", {
      date: "2026-12-31",
      serviceName: "Manicure semipermanente",
      status: "Completato",
      stockDeductedAt: "2026-12-31T10:00:00.000Z",
      packageSessionDeductedAt: "2026-12-31T10:00:00.000Z",
      productCostSnapshot: 999
    });
    expect(sanitized.status).toBe("Completato");
    expect(sanitized).not.toHaveProperty("stockDeductedAt");
    expect(sanitized).not.toHaveProperty("packageSessionDeductedAt");
    expect(sanitized).not.toHaveProperty("productCostSnapshot");
    // Data senza ora normalizzata a mezzogiorno UTC.
    expect(sanitized.date).toBe("2026-12-31T12:00:00.000Z");
  });

  it("tronca le stringhe lunghe e rifiuta numeri non finiti o negativi", () => {
    expect(sanitizeDesktopData("clients", { name: "a".repeat(500) }).name).toHaveLength(200);
    expect(() => sanitizeDesktopData("services", { name: "Viso", price: Number.NaN })).toThrow();
    expect(() => sanitizeDesktopData("services", { name: "Viso", price: -1 })).toThrow();
    expect(() => sanitizeDesktopData("services", { name: "Viso", price: "50" })).toThrow();
  });

  it("status appuntamento fuori enum e date non parseabili sono errori", () => {
    expect(() =>
      sanitizeDesktopData("appointments", { date: "2026-12-31", status: "Fatto" })
    ).toThrow(/status/);
    expect(() => sanitizeDesktopData("appointments", { date: "non-una-data" })).toThrow(/date/);
    expect(() => sanitizeDesktopData("packages", { name: "X", expiresAt: "boh" })).toThrow();
  });

  it("operatori: name diventa displayName, email normalizzata e validata, status/memberUid ignorati", () => {
    const sanitized = sanitizeDesktopData("operators", {
      name: "Francesca",
      email: "  Francesca@Example.IT ",
      role: "operator",
      color: "#c98a9b",
      active: true,
      status: "active",
      memberUid: "uid-inventato"
    });
    expect(sanitized).toEqual({
      displayName: "Francesca",
      email: "francesca@example.it",
      role: "operator",
      color: "#c98a9b",
      active: true
    });
    expect(() =>
      sanitizeDesktopData("operators", { displayName: "X", email: "non-email" })
    ).toThrow(/email/);
    expect(() => sanitizeDesktopData("operators", { displayName: "X", role: "boss" })).toThrow();
  });

  it("pacchetti: deriva sedute residue/usate e rifiuta conteggi incoerenti", () => {
    expect(
      sanitizeDesktopData("packages", { name: "Viso x5", totalSessions: 5, usedSessions: 2 })
    ).toMatchObject({ remainingSessions: 3 });
    expect(
      sanitizeDesktopData("packages", { name: "Viso x5", totalSessions: 5, remainingSessions: 3 })
    ).toMatchObject({ usedSessions: 2 });
    expect(() =>
      sanitizeDesktopData("packages", { name: "Viso x5", totalSessions: 5, usedSessions: 6 })
    ).toThrow();
  });

  it("ricetta servizio: valida voci consumptions", () => {
    const sanitized = sanitizeDesktopData("services", {
      name: "Manicure",
      consumptions: [{ productId: "prod1", quantity: 0.5, unit: "ml", extra: 1 }]
    });
    expect(sanitized.consumptions).toEqual([
      { productId: "prod1", productNameSnapshot: null, quantity: 0.5, unit: "ml" }
    ]);
    expect(() =>
      sanitizeDesktopData("services", {
        name: "Manicure",
        consumptions: [{ productId: "a/b", quantity: 1 }]
      })
    ).toThrow();
    expect(() =>
      sanitizeDesktopData("services", {
        name: "Manicure",
        consumptions: [{ productId: "prod1", quantity: 0 }]
      })
    ).toThrow();
  });

  it("id sicuri: niente slash, vuoto o troppo lungo", () => {
    expect(isSafeDesktopId("abc-123_XYZ")).toBe(true);
    expect(isSafeDesktopId("a/b")).toBe(false);
    expect(isSafeDesktopId("")).toBe(false);
    expect(isSafeDesktopId("x".repeat(129))).toBe(false);
    expect(isSafeDesktopId(42)).toBe(false);
  });

  it("body: changes obbligatorio e massimo 500", () => {
    expect(validateDesktopChangesBody({ changes: [] })).toEqual([]);
    expect(() => validateDesktopChangesBody({})).toThrow(DesktopSyncHttpError);
    expect(() => validateDesktopChangesBody(null)).toThrow(DesktopSyncHttpError);
    expect(() =>
      validateDesktopChangesBody({ changes: Array.from({ length: 501 }, () => ({})) })
    ).toThrow(/500/);
  });

  it("creazione: nome/data/cliente pacchetto obbligatori", () => {
    expect(() => validateDesktopCreate("clients", { name: "" })).toThrow();
    expect(() => validateDesktopCreate("appointments", { serviceName: "Viso" })).toThrow(/date/);
    expect(() =>
      validateDesktopCreate("packages", { name: "X", clientId: "", totalSessions: 5 })
    ).toThrow(/clientId/);
    expect(() =>
      validateDesktopCreate("packages", { name: "X", clientId: "c1", totalSessions: 5 })
    ).not.toThrow();
  });

  it("baseUpdatedAt: ISO o null, altrimenti errore", () => {
    expect(parseBaseUpdatedAt(null)).toBeNull();
    expect(parseBaseUpdatedAt(undefined)).toBeNull();
    expect(parseBaseUpdatedAt("2026-12-31T10:00:00.000Z")?.toISOString()).toBe(
      "2026-12-31T10:00:00.000Z"
    );
    expect(() => parseBaseUpdatedAt("ieri")).toThrow();
    expect(() => parseBaseUpdatedAt(123)).toThrow();
  });
});

describe("desktop sync: serializzazione", () => {
  it("Timestamp in ISO, id in testa, createdAt/updatedAt sempre presenti", () => {
    const created = Timestamp.fromDate(new Date("2026-12-01T09:00:00.000Z"));
    const document = serializeDesktopDocument("app1", {
      serviceName: "Pulizia viso",
      date: Timestamp.fromDate(new Date("2026-12-31T15:00:00.000Z")),
      createdAt: created,
      nested: { startedAt: created },
      list: [created]
    });
    expect(document).toMatchObject({
      id: "app1",
      date: "2026-12-31T15:00:00.000Z",
      createdAt: "2026-12-01T09:00:00.000Z",
      updatedAt: null,
      nested: { startedAt: "2026-12-01T09:00:00.000Z" },
      list: ["2026-12-01T09:00:00.000Z"]
    });
  });

  it("operatori: alias name/active per il desktop", () => {
    const document = serializeDesktopDocument(
      "op1",
      { displayName: "Francesca", email: "f@example.it", status: "invited" },
      "operators"
    );
    expect(document.name).toBe("Francesca");
    expect(document.active).toBe(true);
    const disabled = serializeDesktopDocument(
      "op2",
      { displayName: "Sara", status: "disabled" },
      "operators"
    );
    expect(disabled.active).toBe(false);
  });

  it("config pubblica: null senza apiKey", () => {
    expect(desktopPublicConfig({})).toBeNull();
    expect(
      desktopPublicConfig({
        NEXT_PUBLIC_FIREBASE_API_KEY: "key",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "x.firebaseapp.com",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "x"
      })
    ).toEqual({ apiKey: "key", authDomain: "x.firebaseapp.com", projectId: "x" });
  });
});

describe("desktop sync: conflitti e idempotenza", () => {
  const serverUpdatedAt = Timestamp.fromDate(new Date("2026-12-31T10:00:00.000Z"));

  it("upsert nuovo con base null applica; con base valorizzata ma documento sparito è conflitto", () => {
    expect(
      decideDesktopUpsert({ exists: false, identical: false, baseUpdatedAt: null, serverUpdatedAt: null })
    ).toBe("apply");
    expect(
      decideDesktopUpsert({
        exists: false,
        identical: false,
        baseUpdatedAt: new Date("2026-12-31T10:00:00.000Z"),
        serverUpdatedAt: null
      })
    ).toBe("conflict");
  });

  it("dati identici: noop idempotente anche con base diversa o assente", () => {
    expect(
      decideDesktopUpsert({ exists: true, identical: true, baseUpdatedAt: null, serverUpdatedAt })
    ).toBe("noop");
    expect(
      decideDesktopUpsert({
        exists: true,
        identical: true,
        baseUpdatedAt: new Date("2026-12-01T10:00:00.000Z"),
        serverUpdatedAt
      })
    ).toBe("noop");
  });

  it("dati diversi: base assente o diversa oltre 1s è conflitto, entro 1s applica", () => {
    expect(
      decideDesktopUpsert({ exists: true, identical: false, baseUpdatedAt: null, serverUpdatedAt })
    ).toBe("conflict");
    expect(
      decideDesktopUpsert({
        exists: true,
        identical: false,
        baseUpdatedAt: new Date("2026-12-31T10:00:00.500Z"),
        serverUpdatedAt
      })
    ).toBe("apply");
    expect(
      decideDesktopUpsert({
        exists: true,
        identical: false,
        baseUpdatedAt: new Date("2026-12-31T09:59:00.000Z"),
        serverUpdatedAt
      })
    ).toBe("conflict");
  });

  it("delete: assente noop, base corrispondente applica, mismatch conflitto", () => {
    expect(decideDesktopDelete({ exists: false, baseUpdatedAt: null, serverUpdatedAt: null })).toBe("noop");
    expect(
      decideDesktopDelete({
        exists: true,
        baseUpdatedAt: new Date("2026-12-31T10:00:00.000Z"),
        serverUpdatedAt
      })
    ).toBe("apply");
    expect(decideDesktopDelete({ exists: true, baseUpdatedAt: null, serverUpdatedAt })).toBe("conflict");
    expect(
      decideDesktopDelete({
        exists: true,
        baseUpdatedAt: new Date("2026-12-30T10:00:00.000Z"),
        serverUpdatedAt
      })
    ).toBe("conflict");
  });

  it("confronto identico: date come istanti, null/vuoto equivalenti, default per campi assenti", () => {
    const sanitized = sanitizeDesktopData("appointments", {
      date: "2026-12-31T15:00:00.000Z",
      serviceName: "Viso",
      notes: null,
      status: "Prenotato"
    });
    expect(
      isDesktopDataIdentical("appointments", sanitized, {
        date: Timestamp.fromDate(new Date("2026-12-31T15:00:00.000Z")),
        serviceName: "Viso",
        status: "Prenotato"
      })
    ).toBe(true);
    expect(
      isDesktopDataIdentical("appointments", sanitized, {
        date: Timestamp.fromDate(new Date("2026-12-31T16:00:00.000Z")),
        serviceName: "Viso",
        status: "Prenotato"
      })
    ).toBe(false);
    expect(
      isDesktopDataIdentical("clients", { name: "Giulia", favorite: false, source: "manual" }, { name: "Giulia" })
    ).toBe(true);
    expect(
      isDesktopDataIdentical("operators", { displayName: "Francesca", active: true }, {
        displayName: "Francesca",
        status: "invited"
      })
    ).toBe(true);
    expect(
      isDesktopDataIdentical("operators", { displayName: "Francesca", active: true }, {
        displayName: "Francesca",
        status: "disabled"
      })
    ).toBe(false);
  });
});
