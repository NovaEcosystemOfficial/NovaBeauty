import { describe, expect, it } from "vitest";
import {
  collectOwnDiarioStoragePaths,
  isDeleteConfirmationValid,
  summarizeDeletion
} from "./account-deletion-logic";

describe("isDeleteConfirmationValid", () => {
  it("richiede la frase esatta, tollerando spazi e maiuscole", () => {
    expect(isDeleteConfirmationValid("ELIMINA")).toBe(true);
    expect(isDeleteConfirmationValid(" elimina ")).toBe(true);
    expect(isDeleteConfirmationValid("elimina account")).toBe(false);
    expect(isDeleteConfirmationValid("")).toBe(false);
  });
});

describe("collectOwnDiarioStoragePaths", () => {
  it("raccoglie solo i path del proprio utente, senza duplicati", () => {
    const entries = [
      {
        photosBefore: [{ storagePath: "apps/novabeauty/users/u1/clients/c1/diario/e1/before/a.jpg" }],
        photosAfter: [{ storagePath: "apps/novabeauty/users/u1/clients/c1/diario/e1/before/a.jpg" }],
        photos: [{ storagePath: "apps/novabeauty/users/ALTRO/clients/c9/diario/e9/before/b.jpg" }, {}]
      }
    ];
    expect(collectOwnDiarioStoragePaths(entries, "u1")).toEqual([
      "apps/novabeauty/users/u1/clients/c1/diario/e1/before/a.jpg"
    ]);
  });
});

describe("summarizeDeletion", () => {
  it("dichiara completo solo se tutti i passaggi riescono", () => {
    expect(summarizeDeletion([{ step: "firestore", ok: true }])).toEqual({
      complete: true,
      failedSteps: []
    });
    expect(
      summarizeDeletion([
        { step: "firestore", ok: true },
        { step: "storage", ok: false }
      ])
    ).toEqual({ complete: false, failedSteps: ["storage"] });
  });
});
