import { describe, expect, it } from "vitest";
import { localDateKey } from "./local-date";

describe("localDateKey", () => {
  it("usa anno/mese/giorno locali con padding", () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDateKey(new Date(2026, 11, 30, 0, 30))).toBe("2026-12-30");
  });
});
