import type { StockMovementType } from "@/types/firestore";

export function calculateStockAfterMovement(
  currentQuantity: number,
  type: StockMovementType,
  quantity: number
): number {
  if (!Number.isFinite(currentQuantity) || currentQuantity < 0) {
    throw new Error("Quantità attuale non valida.");
  }
  if (!Number.isFinite(quantity)) {
    throw new Error("Quantità movimento non valida.");
  }

  if (type === "correzione") {
    if (quantity < 0) {
      throw new Error("La nuova quantità non può essere negativa.");
    }
    return quantity;
  }

  if (quantity <= 0) {
    throw new Error("La quantità del movimento deve essere maggiore di zero.");
  }

  const nextQuantity = type === "carico" ? currentQuantity + quantity : currentQuantity - quantity;
  if (nextQuantity < 0) {
    throw new Error("Scorta insufficiente per questo scarico.");
  }

  return nextQuantity;
}

export function stockMovementLabel(type: StockMovementType): string {
  if (type === "carico") return "Carico";
  if (type === "scarico") return "Scarico";
  return "Correzione";
}
