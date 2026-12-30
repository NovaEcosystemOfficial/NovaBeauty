export type InventoryMovementKind =
  | "carico_fornitore"
  | "consumo_servizio"
  | "correzione_inventario"
  | "rottura"
  | "scadenza"
  | "reso_fornitore"
  | "scarico_manuale";

export type InventoryProduct = {
  id: string;
  name: string;
  brand?: string | null;
  category?: string | null;
  unit?: string | null;
  quantity: number;
  minimumQuantity: number;
  targetQuantity?: number | null;
  purchasePrice?: number | null;
  salePrice?: number | null;
  supplierId?: string | null;
  supplierName?: string | null;
  expiryDate?: string | null;
  barcode?: string | null;
};

export type ServiceConsumption = {
  productId: string;
  productNameSnapshot?: string | null;
  quantity: number;
  unit?: string | null;
};

export type InventorySupplier = {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
};

export type ProductAlertKind = "esaurito" | "sotto_scorta" | "scaduto" | "in_scadenza";
export type ProductAlert = { productId: string; kind: ProductAlertKind; label: string };

export const inventoryMovementLabels: Record<InventoryMovementKind, string> = {
  carico_fornitore: "Carico fornitore",
  consumo_servizio: "Consumo servizio",
  correzione_inventario: "Correzione inventario",
  rottura: "Rottura / danneggiato",
  scadenza: "Prodotto scaduto",
  reso_fornitore: "Reso fornitore",
  scarico_manuale: "Scarico manuale"
};

export function movementDirection(kind: InventoryMovementKind): 1 | -1 | 0 {
  if (kind === "carico_fornitore") return 1;
  if (kind === "correzione_inventario") return 0;
  return -1;
}

export function calculateInventoryAfterMovement(
  currentQuantity: number,
  kind: InventoryMovementKind,
  quantity: number
) {
  if (!Number.isFinite(currentQuantity) || currentQuantity < 0) throw new Error("Quantità attuale non valida.");
  if (!Number.isFinite(quantity)) throw new Error("Quantità movimento non valida.");
  if (kind === "correzione_inventario") {
    if (quantity < 0) throw new Error("La quantità contata non può essere negativa.");
    return roundQuantity(quantity);
  }
  if (quantity <= 0) throw new Error("La quantità del movimento deve essere maggiore di zero.");
  const next = currentQuantity + movementDirection(kind) * quantity;
  if (next < -0.000001) throw new Error("Scorta insufficiente per questo movimento.");
  return roundQuantity(Math.max(0, next));
}

export function roundQuantity(value: number) {
  return Math.round(value * 1000) / 1000;
}
export function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

export function serviceConsumptionCost(
  consumptions: ServiceConsumption[] | undefined,
  products: InventoryProduct[]
) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = (consumptions ?? []).flatMap((consumption) => {
    const product = byId.get(consumption.productId);
    if (!product || consumption.quantity <= 0) return [];
    const unitCost = Math.max(0, product.purchasePrice ?? 0);
    return [{
      product,
      quantity: consumption.quantity,
      unit: consumption.unit || product.unit || "pz",
      unitCost,
      totalCost: roundMoney(unitCost * consumption.quantity),
      available: product.quantity >= consumption.quantity
    }];
  });
  return { lines, totalCost: roundMoney(lines.reduce((sum, line) => sum + line.totalCost, 0)) };
}

export function serviceMargin(price: number, consumptions: ServiceConsumption[] | undefined, products: InventoryProduct[]) {
  const cost = serviceConsumptionCost(consumptions, products).totalCost;
  return {
    productCost: cost,
    grossMargin: roundMoney(price - cost),
    marginPercent: price > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : 0
  };
}

export type ConsumptionPlan =
  | { ok: true; lines: ReturnType<typeof serviceConsumptionCost>["lines"]; totalCost: number }
  | { ok: false; lines: ReturnType<typeof serviceConsumptionCost>["lines"]; totalCost: number; shortages: { product: InventoryProduct; required: number; available: number }[] };

export function planServiceConsumption(
  consumptions: ServiceConsumption[] | undefined,
  products: InventoryProduct[]
): ConsumptionPlan {
  const aggregated = new Map<string, number>();
  for (const item of consumptions ?? []) {
    if (item.quantity > 0) aggregated.set(item.productId, (aggregated.get(item.productId) ?? 0) + item.quantity);
  }
  const normalized = [...aggregated].map(([productId, quantity]) => ({ productId, quantity }));
  const { lines, totalCost } = serviceConsumptionCost(normalized, products);
  const byId = new Map(products.map((product) => [product.id, product]));
  const shortages = normalized.flatMap((item) => {
    const product = byId.get(item.productId);
    if (!product) return [];
    return product.quantity < item.quantity
      ? [{ product, required: item.quantity, available: product.quantity }]
      : [];
  });
  return shortages.length ? { ok: false, lines, totalCost, shortages } : { ok: true, lines, totalCost };
}

export function productAlerts(product: InventoryProduct, today = new Date(), expiringWithinDays = 30): ProductAlert[] {
  const alerts: ProductAlert[] = [];
  if (product.quantity <= 0) alerts.push({ productId: product.id, kind: "esaurito", label: "Esaurito" });
  else if (product.quantity <= product.minimumQuantity) alerts.push({ productId: product.id, kind: "sotto_scorta", label: "Sotto scorta" });
  if (product.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(product.expiryDate)) {
    const expiry = Date.parse(`${product.expiryDate}T12:00:00`);
    const start = Date.parse(`${today.toISOString().slice(0, 10)}T12:00:00`);
    const days = Math.floor((expiry - start) / 86_400_000);
    if (days < 0) alerts.push({ productId: product.id, kind: "scaduto", label: "Scaduto" });
    else if (days <= expiringWithinDays) alerts.push({ productId: product.id, kind: "in_scadenza", label: `Scade tra ${days} giorni` });
  }
  return alerts;
}

export function inventoryValue(products: InventoryProduct[]) {
  return roundMoney(products.reduce((sum, product) => sum + Math.max(0, product.quantity) * Math.max(0, product.purchasePrice ?? 0), 0));
}

export type ReorderLine = {
  product: InventoryProduct;
  suggestedQuantity: number;
  estimatedCost: number;
};
export type ReorderGroup = {
  supplier: InventorySupplier;
  lines: ReorderLine[];
  estimatedTotal: number;
  message: string;
};

export function suggestedReorderQuantity(product: InventoryProduct) {
  if (product.quantity > product.minimumQuantity) return 0;
  const target = Math.max(product.targetQuantity ?? 0, product.minimumQuantity * 2, product.minimumQuantity + 1);
  return Math.max(1, Math.ceil(target - product.quantity));
}

export function buildReorderGroups(
  products: InventoryProduct[],
  suppliers: InventorySupplier[],
  businessName = "Beauty&Souls",
  overrides: Record<string, number> = {}
): ReorderGroup[] {
  const supplierById = new Map(suppliers.map((supplier) => [supplier.id, supplier]));
  const groups = new Map<string, ReorderLine[]>();
  for (const product of products) {
    const suggested = overrides[product.id] ?? suggestedReorderQuantity(product);
    if (suggested <= 0) continue;
    const supplierId = product.supplierId || "senza-fornitore";
    const line = {
      product,
      suggestedQuantity: suggested,
      estimatedCost: roundMoney(suggested * Math.max(0, product.purchasePrice ?? 0))
    };
    groups.set(supplierId, [...(groups.get(supplierId) ?? []), line]);
  }
  return [...groups.entries()].map(([supplierId, lines]) => {
    const supplier = supplierById.get(supplierId) ?? {
      id: supplierId,
      name: lines[0]?.product.supplierName || "Fornitore da assegnare"
    };
    const estimatedTotal = roundMoney(lines.reduce((sum, line) => sum + line.estimatedCost, 0));
    const message = [
      `Buongiorno ${supplier.name}, sono ${businessName}. Vorrei ordinare:`,
      ...lines.map((line) => `- ${line.product.name}: ${line.suggestedQuantity} ${line.product.unit || "pz"}`),
      `Totale stimato: ${estimatedTotal.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}.`,
      "Potete confermarmi disponibilità, prezzo e tempi di consegna? Grazie."
    ].join("\n");
    return { supplier, lines, estimatedTotal, message };
  }).sort((a, b) => a.supplier.name.localeCompare(b.supplier.name, "it-IT"));
}

export function inventoryDifferences<T extends InventoryProduct>(products: T[], counted: Record<string, number>) {
  return products.flatMap((product) => {
    const count = counted[product.id];
    if (!Number.isFinite(count) || count < 0 || count === product.quantity) return [];
    return [{ product, countedQuantity: count, difference: roundQuantity(count - product.quantity) }];
  });
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
export function toCsv(rows: unknown[][]) {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}\r\n`;
}
export function inventoryCsv(products: InventoryProduct[], suppliers: InventorySupplier[] = []) {
  const supplierById = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));
  return toCsv([
    ["nome", "marca", "categoria", "quantita", "unita", "soglia_minima", "quantita_obiettivo", "costo_acquisto", "prezzo_vendita", "fornitore", "scadenza", "barcode"],
    ...products.map((p) => [p.name, p.brand ?? "", p.category ?? "", p.quantity, p.unit ?? "pz", p.minimumQuantity, p.targetQuantity ?? "", p.purchasePrice ?? "", p.salePrice ?? "", p.supplierName || supplierById.get(p.supplierId ?? "") || "", p.expiryDate ?? "", p.barcode ?? ""])
  ]);
}
export function reorderCsv(groups: ReorderGroup[]) {
  return toCsv([
    ["fornitore", "prodotto", "quantita_ordinata", "unita", "costo_unitario", "totale_stimato"],
    ...groups.flatMap((group) => group.lines.map((line) => [group.supplier.name, line.product.name, line.suggestedQuantity, line.product.unit ?? "pz", line.product.purchasePrice ?? "", line.estimatedCost]))
  ]);
}

export type ParsedProductCsv = {
  products: Omit<InventoryProduct, "id">[];
  errors: { row: number; message: string }[];
};

function splitCsvLine(line: string, delimiter: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { current += '"'; i++; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim()); current = "";
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}
function parseNumber(value: string | undefined, fallback = 0) {
  if (!value?.trim()) return fallback;
  const parsed = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function parseProductsCsv(input: string): ParsedProductCsv {
  const lines = input.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return { products: [], errors: [{ row: 1, message: "File vuoto." }] };
  const delimiter = lines[0].includes(";") ? ";" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((header) => header.toLocaleLowerCase("it-IT").replace(/[^a-z0-9]/g, ""));
  const index = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const columns = {
    name: index("nome", "prodotto", "name"), brand: index("marca", "brand"), category: index("categoria", "category"),
    quantity: index("quantita", "giacenza", "quantity"), unit: index("unita", "unit"),
    minimum: index("sogliaminima", "minimo", "minimumquantity"), target: index("quantitaobiettivo", "obiettivo", "targetquantity"),
    purchase: index("costoacquisto", "prezzoacquisto", "purchaseprice"), sale: index("prezzovendita", "saleprice"),
    supplier: index("fornitore", "supplier"), expiry: index("scadenza", "expirydate"), barcode: index("barcode", "codiceabarre", "ean")
  };
  if (columns.name < 0) return { products: [], errors: [{ row: 1, message: "Manca la colonna obbligatoria nome." }] };
  const products: ParsedProductCsv["products"] = [];
  const errors: ParsedProductCsv["errors"] = [];
  lines.slice(1).forEach((line, offset) => {
    const row = offset + 2;
    const cells = splitCsvLine(line, delimiter);
    const get = (column: number) => column >= 0 ? cells[column] ?? "" : "";
    const name = get(columns.name).trim();
    const quantity = parseNumber(get(columns.quantity));
    const minimumQuantity = parseNumber(get(columns.minimum));
    const targetQuantity = get(columns.target) ? parseNumber(get(columns.target)) : null;
    const purchasePrice = get(columns.purchase) ? parseNumber(get(columns.purchase)) : null;
    const salePrice = get(columns.sale) ? parseNumber(get(columns.sale)) : null;
    if (!name) { errors.push({ row, message: "Nome prodotto mancante." }); return; }
    if ([quantity, minimumQuantity, targetQuantity ?? 0, purchasePrice ?? 0, salePrice ?? 0].some((value) => Number.isNaN(value) || value < 0)) {
      errors.push({ row, message: `Valori numerici non validi per ${name}.` }); return;
    }
    const expiryDate = get(columns.expiry).trim() || null;
    if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      errors.push({ row, message: `Scadenza non valida per ${name}: usa AAAA-MM-GG.` }); return;
    }
    products.push({
      name, brand: get(columns.brand) || null, category: get(columns.category) || null,
      quantity, unit: get(columns.unit) || "pz", minimumQuantity, targetQuantity,
      purchasePrice, salePrice, supplierName: get(columns.supplier) || null,
      expiryDate, barcode: get(columns.barcode) || null
    });
  });
  return { products, errors };
}
