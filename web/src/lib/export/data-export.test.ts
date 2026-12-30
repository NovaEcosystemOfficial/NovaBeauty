import { describe, expect, it } from "vitest";
import { buildBackupPayload, recordsToCsv, serializeForExport } from "./data-export";

describe("data export", () => {
  it("serializes dates and Firestore-like timestamps to ISO strings", () => {
    expect(
      serializeForExport({
        createdAt: { toDate: () => new Date("2026-12-28T10:00:00.000Z") },
        updatedAt: new Date("2026-12-28T11:00:00.000Z"),
        ignored: undefined
      })
    ).toEqual({
      createdAt: "2026-12-28T10:00:00.000Z",
      updatedAt: "2026-12-28T11:00:00.000Z"
    });
  });

  it("builds a versioned backup payload", () => {
    const payload = buildBackupPayload(
      { clients: [{ id: "1", name: "Giulia" }] },
      new Date("2026-12-28T12:00:00.000Z")
    );

    expect(payload).toEqual({
      app: "Beauty&Souls",
      version: 1,
      exportedAt: "2026-12-28T12:00:00.000Z",
      collections: { clients: [{ id: "1", name: "Giulia" }] }
    });
  });

  it("creates semicolon CSV suitable for Italian Excel and escapes quotes", () => {
    expect(
      recordsToCsv([
        { name: "Giulia Rossi", notes: 'Preferisce "naturale"' },
        { name: "Marco Bianchi", phone: "3331234567" }
      ])
    ).toBe(
      '"name";"notes";"phone"\n"Giulia Rossi";"Preferisce ""naturale""";""\n"Marco Bianchi";"";"3331234567"'
    );
  });

  it("returns empty CSV for no records", () => {
    expect(recordsToCsv([])).toBe("");
  });
});
