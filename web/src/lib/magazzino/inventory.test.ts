import { describe, expect, it } from "vitest";
import {
  buildReorderGroups,
  calculateInventoryAfterMovement,
  inventoryCsv,
  inventoryDifferences,
  inventoryValue,
  parseProductsCsv,
  planServiceConsumption,
  productAlerts,
  serviceMargin
} from "./inventory";

const products = [
  { id: "p1", name: "Colore", quantity: 2, minimumQuantity: 3, targetQuantity: 10, unit: "tubetti", purchasePrice: 8, supplierId: "s1", expiryDate: "2026-12-20" },
  { id: "p2", name: "Ossidante", quantity: 1, minimumQuantity: 2, targetQuantity: 6, unit: "pz", purchasePrice: 5, supplierId: "s1", expiryDate: "2027-01-10" },
  { id: "p3", name: "Crema", quantity: 0, minimumQuantity: 2, targetQuantity: 5, unit: "pz", purchasePrice: 12, supplierId: "s2" }
];

describe("magazzino professionale", () => {
  it("calcola consumi, costo e margine", () => {
    const recipe = [{ productId: "p1", quantity: 1 }, { productId: "p2", quantity: 0.5 }];
    expect(planServiceConsumption(recipe, products).totalCost).toBe(10.5);
    expect(serviceMargin(85, recipe, products)).toEqual({ productCost: 10.5, grossMargin: 74.5, marginPercent: 87.6 });
  });
  it("blocca consumo con giacenza insufficiente e aggrega duplicati", () => {
    const plan = planServiceConsumption([{ productId: "p1", quantity: 2 }, { productId: "p1", quantity: 1 }], products);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.shortages[0]).toMatchObject({ required: 3, available: 2 });
  });
  it("gestisce tipi movimento e inventario", () => {
    expect(calculateInventoryAfterMovement(5, "carico_fornitore", 3)).toBe(8);
    expect(calculateInventoryAfterMovement(5, "rottura", 2)).toBe(3);
    expect(calculateInventoryAfterMovement(5, "correzione_inventario", 7)).toBe(7);
    expect(() => calculateInventoryAfterMovement(1, "reso_fornitore", 2)).toThrow(/insufficiente/);
    expect(inventoryDifferences(products, { p1: 4, p2: 1 })).toEqual([
      expect.objectContaining({ countedQuantity: 4, difference: 2 })
    ]);
  });
  it("raggruppa riordini per fornitore con quantità obiettivo e messaggio", () => {
    const groups = buildReorderGroups(products, [{ id: "s1", name: "Fornitore A" }, { id: "s2", name: "Fornitore B" }], "Studio Test");
    expect(groups).toHaveLength(2);
    expect(groups[0].lines.map((line) => line.suggestedQuantity)).toEqual([8, 5]);
    expect(groups[0].estimatedTotal).toBe(89);
    expect(groups[0].message).toContain("Colore: 8 tubetti");
  });
  it("rileva alert scorta e scadenza e valore", () => {
    expect(productAlerts(products[0], new Date("2026-12-29T12:00:00")).map((a) => a.kind)).toEqual(["sotto_scorta", "scaduto"]);
    expect(productAlerts(products[1], new Date("2026-12-29T12:00:00")).map((a) => a.kind)).toContain("in_scadenza");
    expect(productAlerts(products[2]).map((a) => a.kind)).toContain("esaurito");
    expect(inventoryValue(products)).toBe(21);
  });
  it("importa CSV con errori per riga ed esporta", () => {
    const parsed = parseProductsCsv("nome;quantita;soglia_minima;costo_acquisto;fornitore;barcode\nShampoo;4;2;6,50;Fornitore A;123\n;2;1;3;;\nBad;-1;1;3;;");
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0]).toMatchObject({ name: "Shampoo", quantity: 4, purchasePrice: 6.5, barcode: "123" });
    expect(parsed.errors).toHaveLength(2);
    expect(inventoryCsv(products)).toContain("Colore");
  });
});
