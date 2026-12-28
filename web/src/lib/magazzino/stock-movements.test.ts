import { describe, expect, it } from "vitest";
import { calculateStockAfterMovement } from "./stock-movements";

describe("calculateStockAfterMovement", () => {
  it("adds stock on carico", () => {
    expect(calculateStockAfterMovement(4, "carico", 6)).toBe(10);
  });

  it("removes stock on scarico", () => {
    expect(calculateStockAfterMovement(10, "scarico", 3)).toBe(7);
  });

  it("sets the absolute quantity on correzione", () => {
    expect(calculateStockAfterMovement(10, "correzione", 2)).toBe(2);
    expect(calculateStockAfterMovement(10, "correzione", 0)).toBe(0);
  });

  it("rejects a scarico larger than available stock", () => {
    expect(() => calculateStockAfterMovement(2, "scarico", 3)).toThrow("Scorta insufficiente");
  });

  it("rejects invalid quantities", () => {
    expect(() => calculateStockAfterMovement(2, "carico", 0)).toThrow("maggiore di zero");
    expect(() => calculateStockAfterMovement(2, "correzione", -1)).toThrow("negativa");
    expect(() => calculateStockAfterMovement(-1, "carico", 1)).toThrow("Quantità attuale");
  });
});
