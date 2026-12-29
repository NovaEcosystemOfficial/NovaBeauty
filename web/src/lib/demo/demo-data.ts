import { findAppointmentConflict } from "@/lib/scheduling/appointment-conflicts";
import {
  calculateInventoryAfterMovement,
  inventoryValue,
  planServiceConsumption,
  productAlerts,
  serviceMargin,
  type InventoryMovementKind,
  type ServiceConsumption
} from "@/lib/magazzino/inventory";

export type DemoClient = { id: string; name: string; phone: string; notes: string };
export type DemoService = {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  consumptions: ServiceConsumption[];
};
export type DemoSupplier = { id: string; name: string; phone: string; whatsapp: string; email: string; notes: string };
export type DemoStockMovement = {
  id: string;
  productId: string;
  productNameSnapshot: string;
  kind: InventoryMovementKind;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  unit: string;
  reason: string;
  referenceId: string | null;
  createdAt: string;
};
export type DemoProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity: number;
  threshold: number;
  targetQuantity: number;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  supplierId: string | null;
  expiryDate: string | null;
  barcode: string;
};
export type DemoAppointmentStatus =
  | "Prenotato"
  | "Confermato"
  | "Completato"
  | "Annullato"
  | "Non presentato";
export type DemoAppointment = {
  id: string;
  clientId: string;
  serviceId: string;
  date: string;
  time: string;
  status: DemoAppointmentStatus;
  notes: string;
  stockDeductedAt: string | null;
  productCostSnapshot: number | null;
};
export type DemoBusiness = {
  name: string;
  type: "Centro estetico" | "Parrucchiere" | "Barber shop";
  openingTime: string;
  closingTime: string;
};
export type DemoState = {
  version: 3;
  business: DemoBusiness;
  onboardingCompleted: boolean;
  clients: DemoClient[];
  services: DemoService[];
  products: DemoProduct[];
  suppliers: DemoSupplier[];
  stockMovements: DemoStockMovement[];
  appointments: DemoAppointment[];
};

export const DEMO_STORAGE_KEY = "novabeauty-demo-v1";
export const demoAppointmentStatuses: DemoAppointmentStatus[] = [
  "Prenotato",
  "Confermato",
  "Completato",
  "Annullato",
  "Non presentato"
];

function isoDate(offsetDays: number, base = new Date()) {
  const date = new Date(base);
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function createDemoSuppliers(): DemoSupplier[] {
  return [
    { id: "supplier-1", name: "Beauty Pro Distribuzione", phone: "02 555 0101", whatsapp: "333 555 0101", email: "ordini@example.com", notes: "Consegna 48 ore" },
    { id: "supplier-2", name: "Estetica Forniture", phone: "06 555 0202", whatsapp: "340 555 0202", email: "vendite@example.com", notes: "Prodotti viso e corpo" }
  ];
}

export function createDemoProducts(base = new Date()): DemoProduct[] {
  return [
    { id: "product-1", name: "Shampoo professionale 1L", brand: "Nova Hair", category: "Capelli", quantity: 6, threshold: 3, targetQuantity: 10, unit: "pz", purchasePrice: 9, salePrice: 18, supplierId: "supplier-1", expiryDate: isoDate(180, base), barcode: "800000000001" },
    { id: "product-2", name: "Colore biondo cenere", brand: "Chroma", category: "Colore", quantity: 2, threshold: 4, targetQuantity: 12, unit: "tubetti", purchasePrice: 8, salePrice: 0, supplierId: "supplier-1", expiryDate: isoDate(90, base), barcode: "800000000002" },
    { id: "product-3", name: "Ossidante 20 volumi", brand: "Chroma", category: "Colore", quantity: 3, threshold: 3, targetQuantity: 8, unit: "pz", purchasePrice: 5, salePrice: 0, supplierId: "supplier-1", expiryDate: isoDate(20, base), barcode: "800000000003" },
    { id: "product-4", name: "Olio barba", brand: "Barber Lab", category: "Barba", quantity: 8, threshold: 3, targetQuantity: 10, unit: "pz", purchasePrice: 6, salePrice: 16, supplierId: "supplier-1", expiryDate: isoDate(240, base), barcode: "800000000004" },
    { id: "product-5", name: "Maschera viso idratante", brand: "Derma Soul", category: "Viso", quantity: 1, threshold: 3, targetQuantity: 8, unit: "pz", purchasePrice: 12, salePrice: 28, supplierId: "supplier-2", expiryDate: isoDate(-2, base), barcode: "800000000005" },
    { id: "product-6", name: "Crema lenitiva viso", brand: "Derma Soul", category: "Viso", quantity: 0, threshold: 2, targetQuantity: 6, unit: "pz", purchasePrice: 10, salePrice: 24, supplierId: "supplier-2", expiryDate: isoDate(120, base), barcode: "800000000006" }
  ];
}

export function createDemoState(base = new Date()): DemoState {
  return {
    version: 3,
    business: {
      name: "Studio Nova Demo",
      type: "Centro estetico",
      openingTime: "09:00",
      closingTime: "19:00"
    },
    onboardingCompleted: false,
    clients: [
      { id: "client-1", name: "Giulia Romano", phone: "333 123 4567", notes: "Preferisce appuntamenti al mattino" },
      { id: "client-2", name: "Marco Bianchi", phone: "340 987 6543", notes: "Barba e capelli ogni 3 settimane" },
      { id: "client-3", name: "Sara Conti", phone: "347 555 0198", notes: "Pelle sensibile" },
      { id: "client-4", name: "Luca Ferrari", phone: "328 444 2211", notes: "Nuovo cliente" },
      { id: "client-5", name: "Elena Greco", phone: "339 222 3344", notes: "Da richiamare dopo no-show" }
    ],
    services: [
      { id: "service-1", name: "Taglio e piega", durationMinutes: 60, price: 45, consumptions: [{ productId: "product-1", quantity: 0.05, unit: "pz" }] },
      { id: "service-2", name: "Colore completo", durationMinutes: 120, price: 85, consumptions: [{ productId: "product-2", quantity: 1, unit: "tubetti" }, { productId: "product-3", quantity: 0.5, unit: "pz" }] },
      { id: "service-3", name: "Trattamento viso", durationMinutes: 75, price: 65, consumptions: [{ productId: "product-5", quantity: 0.2, unit: "pz" }, { productId: "product-6", quantity: 0.1, unit: "pz" }] },
      { id: "service-4", name: "Barba premium", durationMinutes: 45, price: 30, consumptions: [{ productId: "product-4", quantity: 0.05, unit: "pz" }] }
    ],
    products: createDemoProducts(base),
    suppliers: createDemoSuppliers(),
    stockMovements: [],
    appointments: [
      { id: "appointment-1", clientId: "client-1", serviceId: "service-1", date: isoDate(0, base), time: "09:30", status: "Confermato", notes: "", stockDeductedAt: null, productCostSnapshot: null },
      { id: "appointment-2", clientId: "client-2", serviceId: "service-4", date: isoDate(0, base), time: "11:00", status: "Prenotato", notes: "", stockDeductedAt: null, productCostSnapshot: null },
      { id: "appointment-3", clientId: "client-3", serviceId: "service-3", date: isoDate(0, base), time: "15:30", status: "Prenotato", notes: "Test patch già effettuato", stockDeductedAt: null, productCostSnapshot: null },
      { id: "appointment-4", clientId: "client-4", serviceId: "service-1", date: isoDate(1, base), time: "10:00", status: "Confermato", notes: "", stockDeductedAt: null, productCostSnapshot: null },
      { id: "appointment-5", clientId: "client-1", serviceId: "service-2", date: isoDate(-2, base), time: "14:00", status: "Completato", notes: "", stockDeductedAt: "demo-seed", productCostSnapshot: 10.5 },
      { id: "appointment-6", clientId: "client-3", serviceId: "service-3", date: isoDate(-5, base), time: "16:00", status: "Completato", notes: "", stockDeductedAt: "demo-seed", productCostSnapshot: 3.4 },
      { id: "appointment-7", clientId: "client-5", serviceId: "service-3", date: isoDate(-9, base), time: "12:00", status: "Non presentato", notes: "Da richiamare", stockDeductedAt: null, productCostSnapshot: null }
    ]
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function text(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}
function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function migrateDemoState(value: unknown): DemoState | null {
  const parsed = asRecord(value);
  if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.services) || !Array.isArray(parsed.appointments)) {
    return null;
  }
  const defaults = createDemoState();
  const business = asRecord(parsed.business);
  const clients = parsed.clients.flatMap((item, index) => {
    const client = asRecord(item);
    if (!client || !text(client.name).trim()) return [];
    return [{
      id: text(client.id, `client-migrated-${index + 1}`),
      name: text(client.name),
      phone: text(client.phone),
      notes: text(client.notes)
    }];
  });
  const services = parsed.services.flatMap((item, index) => {
    const service = asRecord(item);
    if (!service || !text(service.name).trim()) return [];
    return [{
      id: text(service.id, `service-migrated-${index + 1}`),
      name: text(service.name),
      durationMinutes: Math.max(5, Math.round(finiteNumber(service.durationMinutes, 60))),
      price: Math.max(0, finiteNumber(service.price, 0)),
      consumptions: Array.isArray(service.consumptions)
        ? service.consumptions.flatMap((item) => {
            const consumption = asRecord(item);
            if (!consumption || !text(consumption.productId) || finiteNumber(consumption.quantity, 0) <= 0) return [];
            return [{ productId: text(consumption.productId), quantity: finiteNumber(consumption.quantity, 0), unit: text(consumption.unit) || undefined }];
          })
        : (defaults.services.find((item) => item.id === text(service.id))?.consumptions ?? [])
    }];
  });
  if (!clients.length || !services.length) return null;
  const clientIds = new Set(clients.map((client) => client.id));
  const serviceIds = new Set(services.map((service) => service.id));
  const appointments = parsed.appointments.flatMap((item, index) => {
    const appointment = asRecord(item);
    if (!appointment || !clientIds.has(text(appointment.clientId)) || !serviceIds.has(text(appointment.serviceId))) return [];
    const status = demoAppointmentStatuses.includes(appointment.status as DemoAppointmentStatus)
      ? (appointment.status as DemoAppointmentStatus)
      : "Prenotato";
    return [{
      id: text(appointment.id, `appointment-migrated-${index + 1}`),
      clientId: text(appointment.clientId),
      serviceId: text(appointment.serviceId),
      date: /^\d{4}-\d{2}-\d{2}$/.test(text(appointment.date)) ? text(appointment.date) : isoDate(0),
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(appointment.time)) ? text(appointment.time) : "09:00",
      status,
      notes: text(appointment.notes),
      stockDeductedAt: text(appointment.stockDeductedAt) || (status === "Completato" ? "migrated-v2" : null),
      productCostSnapshot: typeof appointment.productCostSnapshot === "number" ? appointment.productCostSnapshot : null
    }];
  });
  const suppliers = Array.isArray(parsed.suppliers)
    ? parsed.suppliers.flatMap((item, index) => {
        const supplier = asRecord(item);
        if (!supplier || !text(supplier.name).trim()) return [];
        return [{
          id: text(supplier.id, `supplier-migrated-${index + 1}`),
          name: text(supplier.name),
          phone: text(supplier.phone),
          whatsapp: text(supplier.whatsapp),
          email: text(supplier.email),
          notes: text(supplier.notes)
        }];
      })
    : createDemoSuppliers();
  const supplierIds = new Set(suppliers.map((supplier) => supplier.id));
  const defaultProducts = createDemoProducts();
  const products = Array.isArray(parsed.products)
    ? parsed.products.flatMap((item, index) => {
        const product = asRecord(item);
        if (!product || !text(product.name).trim()) return [];
        const id = text(product.id, `product-migrated-${index + 1}`);
        const fallback = defaultProducts.find((item) => item.id === id);
        const supplierId = text(product.supplierId) || fallback?.supplierId || null;
        return [{
          id,
          name: text(product.name),
          brand: text(product.brand, fallback?.brand ?? ""),
          category: text(product.category, fallback?.category ?? "Generale"),
          quantity: Math.max(0, finiteNumber(product.quantity, 0)),
          threshold: Math.max(0, finiteNumber(product.threshold, fallback?.threshold ?? 1)),
          targetQuantity: Math.max(0, finiteNumber(product.targetQuantity, fallback?.targetQuantity ?? Math.max(2, finiteNumber(product.threshold, 1) * 2))),
          unit: text(product.unit, fallback?.unit ?? "pz") || "pz",
          purchasePrice: Math.max(0, finiteNumber(product.purchasePrice, fallback?.purchasePrice ?? 0)),
          salePrice: Math.max(0, finiteNumber(product.salePrice, fallback?.salePrice ?? 0)),
          supplierId: supplierId && supplierIds.has(supplierId) ? supplierId : null,
          expiryDate: /^\d{4}-\d{2}-\d{2}$/.test(text(product.expiryDate)) ? text(product.expiryDate) : fallback?.expiryDate ?? null,
          barcode: text(product.barcode, fallback?.barcode ?? "")
        }];
      })
    : defaultProducts;
  const productIds = new Set(products.map((product) => product.id));
  const movementKinds: InventoryMovementKind[] = ["carico_fornitore", "consumo_servizio", "correzione_inventario", "rottura", "scadenza", "reso_fornitore", "scarico_manuale"];
  const stockMovements = Array.isArray(parsed.stockMovements)
    ? parsed.stockMovements.flatMap((item, index) => {
        const movement = asRecord(item);
        if (!movement || !productIds.has(text(movement.productId)) || !movementKinds.includes(movement.kind as InventoryMovementKind)) return [];
        return [{
          id: text(movement.id, `movement-migrated-${index + 1}`),
          productId: text(movement.productId),
          productNameSnapshot: text(movement.productNameSnapshot),
          kind: movement.kind as InventoryMovementKind,
          quantity: Math.max(0, finiteNumber(movement.quantity, 0)),
          quantityBefore: Math.max(0, finiteNumber(movement.quantityBefore, 0)),
          quantityAfter: Math.max(0, finiteNumber(movement.quantityAfter, 0)),
          unit: text(movement.unit, "pz"),
          reason: text(movement.reason),
          referenceId: text(movement.referenceId) || null,
          createdAt: text(movement.createdAt, new Date().toISOString())
        }];
      })
    : [];
  const businessType = ["Centro estetico", "Parrucchiere", "Barber shop"].includes(text(business?.type))
    ? (text(business?.type) as DemoBusiness["type"])
    : defaults.business.type;
  return {
    version: 3,
    business: {
      name: text(business?.name, defaults.business.name) || defaults.business.name,
      type: businessType,
      openingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.openingTime)) ? text(business?.openingTime) : defaults.business.openingTime,
      closingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.closingTime)) ? text(business?.closingTime) : defaults.business.closingTime
    },
    onboardingCompleted: parsed.onboardingCompleted === true,
    clients,
    services: services.map((service) => ({
      ...service,
      consumptions: service.consumptions.filter((consumption) => productIds.has(consumption.productId))
    })),
    products,
    suppliers,
    stockMovements,
    appointments
  };
}

export function parseDemoState(value: string | null): DemoState | null {
  if (!value) return null;
  try {
    return migrateDemoState(JSON.parse(value));
  } catch {
    return null;
  }
}

export function searchDemoClients(clients: DemoClient[], query: string) {
  const normalized = query.trim().toLocaleLowerCase("it-IT");
  if (!normalized) return clients;
  return clients.filter((client) =>
    [client.name, client.phone, client.notes].some((field) =>
      field.toLocaleLowerCase("it-IT").includes(normalized)
    )
  );
}

export function findDemoAppointmentConflict(
  state: DemoState,
  candidate: Pick<DemoAppointment, "date" | "time" | "serviceId">,
  excludeAppointmentId?: string
) {
  const durationByService = new Map(state.services.map((service) => [service.id, service.durationMinutes]));
  const candidateDuration = durationByService.get(candidate.serviceId);
  if (!candidateDuration) return null;
  return findAppointmentConflict(
    state.appointments.map((appointment) => ({
      ...appointment,
      durationMinutes: durationByService.get(appointment.serviceId) ?? 0
    })),
    { date: candidate.date, time: candidate.time, durationMinutes: candidateDuration },
    excludeAppointmentId
  );
}

export function demoProductToInventory(product: DemoProduct) {
  return {
    ...product,
    minimumQuantity: product.threshold,
    supplierName: null
  };
}
export function demoSupplierToInventory(supplier: DemoSupplier) {
  return { id: supplier.id, name: supplier.name, phone: supplier.phone, whatsapp: supplier.whatsapp, email: supplier.email };
}

export function calculateDemoStats(state: DemoState, today = isoDate(0)) {
  const priceByService = new Map(state.services.map((service) => [service.id, service.price]));
  const revenueFor = (appointments: DemoAppointment[]) =>
    appointments.reduce((total, appointment) => total + (priceByService.get(appointment.serviceId) ?? 0), 0);
  const billable = state.appointments.filter(
    (appointment) => appointment.status !== "Annullato" && appointment.status !== "Non presentato"
  );
  const completed = billable.filter((appointment) => appointment.status === "Completato");
  const scheduled = billable.filter(
    (appointment) => appointment.status === "Prenotato" || appointment.status === "Confermato"
  );
  const todayAppointments = billable.filter((appointment) => appointment.date === today);
  const todayCompleted = completed.filter((appointment) => appointment.date === today);
  const todayScheduled = scheduled.filter((appointment) => appointment.date === today);
  const noShows = state.appointments.filter((appointment) => appointment.status === "Non presentato");
  const finished = completed.length + noShows.length;
  const serviceCounts = new Map<string, { count: number; revenue: number }>();
  completed.forEach((appointment) => {
    const current = serviceCounts.get(appointment.serviceId) ?? { count: 0, revenue: 0 };
    serviceCounts.set(appointment.serviceId, {
      count: current.count + 1,
      revenue: current.revenue + (priceByService.get(appointment.serviceId) ?? 0)
    });
  });
  const topServiceEntry = [...serviceCounts.entries()].sort(
    (a, b) => b[1].count - a[1].count || b[1].revenue - a[1].revenue
  )[0];
  const revenue = revenueFor(completed);
  return {
    todayAppointments: todayAppointments.length,
    totalClients: state.clients.length,
    completedAppointments: completed.length,
    revenue,
    averageTicket: completed.length ? revenue / completed.length : 0,
    expectedToday: revenueFor(todayCompleted) + revenueFor(todayScheduled),
    completedTodayRevenue: revenueFor(todayCompleted),
    expectedRevenue: revenue + revenueFor(scheduled),
    scheduledRevenue: revenueFor(scheduled),
    noShowCount: noShows.length,
    noShowRate: finished ? noShows.length / finished : 0,
    lowStockCount: state.products.filter((product) => product.quantity <= product.threshold).length,
    inventoryAlertCount: state.products.reduce((sum, product) => sum + productAlerts(demoProductToInventory(product)).length, 0),
    inventoryValue: inventoryValue(state.products.map(demoProductToInventory)),
    productCostCompleted: Math.round(completed.reduce((sum, appointment) => {
      if (appointment.productCostSnapshot !== null) return sum + appointment.productCostSnapshot;
      const service = state.services.find((item) => item.id === appointment.serviceId);
      return sum + (service ? serviceMargin(service.price, service.consumptions, state.products.map(demoProductToInventory)).productCost : 0);
    }, 0) * 100) / 100,
    topService: topServiceEntry
      ? {
          service: state.services.find((service) => service.id === topServiceEntry[0]) ?? null,
          count: topServiceEntry[1].count,
          revenue: topServiceEntry[1].revenue
        }
      : null
  };
}

export function getNextDemoAppointment(state: DemoState, today = isoDate(0), currentTime = "00:00") {
  return (
    [...state.appointments]
      .filter(
        (appointment) =>
          (appointment.status === "Prenotato" || appointment.status === "Confermato") &&
          (appointment.date > today || (appointment.date === today && appointment.time >= currentTime))
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] ?? null
  );
}

export type DemoRecall = { client: DemoClient; reason: string; priority: number };
export function getDemoClientsToRecall(state: DemoState, today = isoDate(0), inactiveDays = 45): DemoRecall[] {
  const todayMs = Date.parse(`${today}T12:00:00`);
  return state.clients
    .flatMap((client) => {
      const appointments = state.appointments.filter((appointment) => appointment.clientId === client.id);
      const hasFuture = appointments.some(
        (appointment) =>
          appointment.date >= today &&
          (appointment.status === "Prenotato" || appointment.status === "Confermato")
      );
      if (hasFuture) return [];
      const noShow = appointments.some((appointment) => appointment.status === "Non presentato");
      if (noShow) return [{ client, reason: "Non si è presentato: richiamalo per riprogrammare", priority: 3 }];
      const completedDates = appointments
        .filter((appointment) => appointment.status === "Completato")
        .map((appointment) => appointment.date)
        .sort();
      const lastVisit = completedDates.at(-1);
      if (!lastVisit) return [{ client, reason: "Nessuna visita completata registrata", priority: 1 }];
      const days = Math.floor((todayMs - Date.parse(`${lastVisit}T12:00:00`)) / 86_400_000);
      return days >= inactiveDays
        ? [{ client, reason: `Ultima visita ${days} giorni fa`, priority: 2 }]
        : [];
    })
    .sort((a, b) => b.priority - a.priority || a.client.name.localeCompare(b.client.name, "it-IT"));
}

export function adjustDemoStock(state: DemoState, productId: string, delta: number): DemoState | null {
  try {
    return applyDemoStockMovement(state, productId, delta > 0 ? "carico_fornitore" : "scarico_manuale", Math.abs(delta), "Movimento manuale demo");
  } catch {
    return null;
  }
}

export function applyDemoStockMovement(
  state: DemoState,
  productId: string,
  kind: InventoryMovementKind,
  quantity: number,
  reason: string,
  referenceId: string | null = null,
  now = new Date()
): DemoState {
  const product = state.products.find((item) => item.id === productId);
  if (!product) throw new Error("Prodotto non trovato.");
  const quantityAfter = calculateInventoryAfterMovement(product.quantity, kind, quantity);
  const movement: DemoStockMovement = {
    id: `movement-${now.getTime()}-${productId}`,
    productId,
    productNameSnapshot: product.name,
    kind,
    quantity,
    quantityBefore: product.quantity,
    quantityAfter,
    unit: product.unit,
    reason: reason.trim(),
    referenceId,
    createdAt: now.toISOString()
  };
  return {
    ...state,
    products: state.products.map((item) => item.id === productId ? { ...item, quantity: quantityAfter } : item),
    stockMovements: [movement, ...state.stockMovements]
  };
}

export function completeDemoAppointment(state: DemoState, appointmentId: string, now = new Date()): DemoState {
  const appointment = state.appointments.find((item) => item.id === appointmentId);
  if (!appointment) throw new Error("Appuntamento non trovato.");
  if (appointment.status === "Completato" && appointment.stockDeductedAt) return state;
  if (appointment.status === "Annullato" || appointment.status === "Non presentato") {
    throw new Error("Non puoi completare un appuntamento annullato o non presentato.");
  }
  const service = state.services.find((item) => item.id === appointment.serviceId);
  if (!service) throw new Error("Servizio non trovato.");
  const plan = planServiceConsumption(service.consumptions, state.products.map(demoProductToInventory));
  if (!plan.ok) {
    const details = plan.shortages.map((item) => `${item.product.name}: servono ${item.required}, disponibili ${item.available}`).join("; ");
    throw new Error(`Giacenza insufficiente. ${details}. Carica il prodotto o modifica la ricetta del servizio.`);
  }
  let next = state;
  for (const line of plan.lines) {
    next = applyDemoStockMovement(
      next,
      line.product.id,
      "consumo_servizio",
      line.quantity,
      `Consumo per ${service.name}`,
      appointment.id,
      now
    );
  }
  return {
    ...next,
    appointments: next.appointments.map((item) =>
      item.id === appointmentId
        ? { ...item, status: "Completato", stockDeductedAt: now.toISOString(), productCostSnapshot: plan.totalCost }
        : item
    )
  };
}

export function applyDemoInventoryCount(
  state: DemoState,
  counted: Record<string, number>,
  now = new Date()
): DemoState {
  let next = state;
  for (const product of state.products) {
    const count = counted[product.id];
    if (!Number.isFinite(count) || count < 0 || count === product.quantity) continue;
    next = applyDemoStockMovement(
      next,
      product.id,
      "correzione_inventario",
      count,
      `Inventario rapido: contati ${count} ${product.unit}, differenza ${count - product.quantity}`,
      null,
      now
    );
  }
  return next;
}

export function normalizeItalianPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0039")) return digits.slice(2);
  if (digits.startsWith("39") && digits.length >= 11) return digits;
  if (digits.startsWith("3") && digits.length === 10) return `39${digits}`;
  return digits;
}

export function whatsappReminderUrl(
  client: DemoClient,
  appointment: DemoAppointment,
  service: DemoService,
  businessName: string
) {
  const phone = normalizeItalianPhone(client.phone);
  if (phone.length < 10) return null;
  const date = new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date(`${appointment.date}T12:00:00`));
  const message = `Ciao ${client.name.split(" ")[0]}, ti ricordiamo l'appuntamento da ${businessName} ${date} alle ${appointment.time} per ${service.name}. Se devi spostarlo, rispondi a questo messaggio. Grazie!`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function isDemoModeEnabled(value: string | null = process.env.NEXT_PUBLIC_DEMO_MODE ?? null) {
  return value === "true";
}
