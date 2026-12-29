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

export type DemoClient = {
  id: string;
  name: string;
  phone: string;
  notes: string;
  allergies: string;
  contraindications: string;
  healthNotes: string;
  preferences: string;
  nextRecallDate: string | null;
};
export type DemoService = {
  id: string;
  name: string;
  category: string;
  durationMinutes: number;
  price: number;
  recallAfterDays: number | null;
  consumptions: ServiceConsumption[];
};
export type DemoTreatmentPackage = {
  id: string;
  clientId: string;
  serviceId: string;
  name: string;
  totalSessions: number;
  usedSessions: number;
  price: number;
  purchasedAt: string;
  expiresAt: string | null;
  notes: string;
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
export type DemoWorkLocation = "studio" | "domicilio" | "entrambi";
export type DemoAppointmentLocation = "centro" | "studio" | "domicilio";
export type DemoAppointment = {
  id: string;
  clientId: string;
  serviceId: string;
  date: string;
  time: string;
  status: DemoAppointmentStatus;
  notes: string;
  locationType: DemoAppointmentLocation;
  room: string;
  operatorName: string;
  address: string;
  travelBufferMinutes: number;
  packageId: string | null;
  packageSessionDeductedAt: string | null;
  stockDeductedAt: string | null;
  productCostSnapshot: number | null;
  startedAt: string | null;
  issueReportedAt: string | null;
  issueNote: string;
};
export type DemoRole = "independent" | "owner" | "employee";
export type DemoIntroChoice = "alone" | "center" | "employee";
export const DEMO_INTRO_SLIDE_COUNT = 3;
export type DemoBusiness = {
  name: string;
  mode: "Centro estetico" | "Estetista indipendente";
  workLocation: DemoWorkLocation;
  openingTime: string;
  closingTime: string;
  defaultTravelBufferMinutes: number;
  rooms: string[];
  operators: string[];
};
export type DemoState = {
  version: 6;
  business: DemoBusiness;
  onboardingCompleted: boolean;
  introSeen: boolean;
  demoRole: DemoRole | null;
  employeeName: string;
  clients: DemoClient[];
  services: DemoService[];
  products: DemoProduct[];
  suppliers: DemoSupplier[];
  stockMovements: DemoStockMovement[];
  appointments: DemoAppointment[];
  packages: DemoTreatmentPackage[];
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
    { id: "supplier-1", name: "Estetica Pro Distribuzione", phone: "02 555 0101", whatsapp: "333 555 0101", email: "ordini@example.com", notes: "Cera, monouso e unghie · consegna 48 ore" },
    { id: "supplier-2", name: "Derma Soul Forniture", phone: "06 555 0202", whatsapp: "340 555 0202", email: "vendite@example.com", notes: "Prodotti viso, corpo e ciglia" }
  ];
}

export function createDemoProducts(base = new Date()): DemoProduct[] {
  return [
    { id: "product-1", name: "Detergente viso delicato 500 ml", brand: "Derma Soul", category: "Viso", quantity: 5, threshold: 2, targetQuantity: 8, unit: "pz", purchasePrice: 11, salePrice: 24, supplierId: "supplier-2", expiryDate: isoDate(180, base), barcode: "800000000001" },
    { id: "product-2", name: "Cera liposolubile al miele 800 ml", brand: "Estetica Pro", category: "Ceretta", quantity: 2, threshold: 3, targetQuantity: 8, unit: "barattoli", purchasePrice: 9, salePrice: 0, supplierId: "supplier-1", expiryDate: isoDate(150, base), barcode: "800000000002" },
    { id: "product-3", name: "Strisce ceretta TNT", brand: "Estetica Pro", category: "Monouso", quantity: 240, threshold: 100, targetQuantity: 500, unit: "pz", purchasePrice: 0.04, salePrice: 0, supplierId: "supplier-1", expiryDate: isoDate(365, base), barcode: "800000000003" },
    { id: "product-4", name: "Olio massaggio neutro 1L", brand: "Derma Soul", category: "Corpo", quantity: 4, threshold: 2, targetQuantity: 6, unit: "pz", purchasePrice: 13, salePrice: 0, supplierId: "supplier-2", expiryDate: isoDate(240, base), barcode: "800000000004" },
    { id: "product-5", name: "Maschera viso idratante", brand: "Derma Soul", category: "Viso", quantity: 2, threshold: 3, targetQuantity: 8, unit: "pz", purchasePrice: 12, salePrice: 28, supplierId: "supplier-2", expiryDate: isoDate(18, base), barcode: "800000000005" },
    { id: "product-6", name: "Crema lenitiva post-trattamento", brand: "Derma Soul", category: "Viso", quantity: 1, threshold: 2, targetQuantity: 6, unit: "pz", purchasePrice: 10, salePrice: 24, supplierId: "supplier-2", expiryDate: isoDate(120, base), barcode: "800000000006" },
    { id: "product-7", name: "Base semipermanente trasparente", brand: "Nail Soul", category: "Unghie", quantity: 3, threshold: 2, targetQuantity: 6, unit: "pz", purchasePrice: 8, salePrice: 0, supplierId: "supplier-1", expiryDate: isoDate(200, base), barcode: "800000000007" },
    { id: "product-8", name: "Kit laminazione ciglia", brand: "Lash Soul", category: "Ciglia e sopracciglia", quantity: 1, threshold: 2, targetQuantity: 4, unit: "kit", purchasePrice: 18, salePrice: 0, supplierId: "supplier-2", expiryDate: isoDate(75, base), barcode: "800000000008" }
  ];
}

export function createDemoState(base = new Date()): DemoState {
  return {
    version: 6,
    introSeen: false,
    demoRole: null,
    employeeName: "Francesca",
    business: {
      name: "Centro Estetico Nova Demo",
      mode: "Centro estetico",
      workLocation: "studio",
      openingTime: "09:00",
      closingTime: "19:00",
      defaultTravelBufferMinutes: 20,
      rooms: ["Cabina 1", "Cabina 2", "Cabina 4"],
      operators: ["Francesca", "Giulia", "Martina"]
    },
    onboardingCompleted: false,
    clients: [
      { id: "client-1", name: "Giulia Romano", phone: "333 123 4567", notes: "Preferisce appuntamenti al mattino", allergies: "Nessuna allergia dichiarata", contraindications: "", healthNotes: "", preferences: "Pressione delicata, profumi leggeri", nextRecallDate: isoDate(2, base) },
      { id: "client-2", name: "Francesca Bianchi", phone: "340 987 6543", notes: "Semipermanente ogni 3 settimane", allergies: "Sensibilità dichiarata ad alcuni adesivi", contraindications: "Verificare sempre lo stato delle unghie prima del refill", healthNotes: "", preferences: "Colori nude", nextRecallDate: isoDate(-1, base) },
      { id: "client-3", name: "Sara Conti", phone: "347 555 0198", notes: "Pelle sensibile", allergies: "Profumi intensi", contraindications: "Evitare prodotti non testati su di lei", healthNotes: "Informazioni fornite dalla cliente, da verificare a ogni trattamento", preferences: "Trattamenti lenitivi", nextRecallDate: null },
      { id: "client-4", name: "Chiara Ferrari", phone: "328 444 2211", notes: "Nuova cliente", allergies: "", contraindications: "", healthNotes: "", preferences: "Ceretta delicata", nextRecallDate: null },
      { id: "client-5", name: "Elena Greco", phone: "339 222 3344", notes: "Da richiamare dopo no-show", allergies: "", contraindications: "", healthNotes: "", preferences: "Massaggio rilassante", nextRecallDate: isoDate(0, base) },
      { id: "client-6", name: "Alessia Moretti", phone: "335 777 8899", notes: "Preferisce forma mandorla", allergies: "Sensibilità dichiarata ai profumi forti", contraindications: "Controllare cuticole prima del semipermanente", healthNotes: "", preferences: "Colori latte e nude", nextRecallDate: null }
    ],
    services: [
      { id: "service-1", name: "Pulizia viso", category: "Viso", durationMinutes: 60, price: 55, recallAfterDays: 42, consumptions: [{ productId: "product-1", quantity: 0.05, unit: "pz" }, { productId: "product-5", quantity: 0.15, unit: "pz" }, { productId: "product-6", quantity: 0.05, unit: "pz" }] },
      { id: "service-2", name: "Ceretta completa", category: "Ceretta", durationMinutes: 60, price: 45, recallAfterDays: 28, consumptions: [{ productId: "product-2", quantity: 0.25, unit: "barattoli" }, { productId: "product-3", quantity: 24, unit: "pz" }] },
      { id: "service-3", name: "Trattamento viso idratante", category: "Viso", durationMinutes: 75, price: 70, recallAfterDays: 35, consumptions: [{ productId: "product-1", quantity: 0.04, unit: "pz" }, { productId: "product-5", quantity: 0.2, unit: "pz" }, { productId: "product-6", quantity: 0.08, unit: "pz" }] },
      { id: "service-4", name: "Massaggio rilassante", category: "Corpo", durationMinutes: 60, price: 60, recallAfterDays: 30, consumptions: [{ productId: "product-4", quantity: 0.05, unit: "pz" }] },
      { id: "service-5", name: "Manicure semipermanente", category: "Unghie", durationMinutes: 60, price: 35, recallAfterDays: 21, consumptions: [{ productId: "product-7", quantity: 0.04, unit: "pz" }] },
      { id: "service-6", name: "Pedicure estetico", category: "Unghie", durationMinutes: 60, price: 40, recallAfterDays: 35, consumptions: [{ productId: "product-6", quantity: 0.04, unit: "pz" }] },
      { id: "service-7", name: "Laminazione ciglia", category: "Ciglia e sopracciglia", durationMinutes: 60, price: 55, recallAfterDays: 42, consumptions: [{ productId: "product-8", quantity: 0.12, unit: "kit" }] },
      { id: "service-8", name: "Trattamento corpo drenante", category: "Corpo", durationMinutes: 75, price: 75, recallAfterDays: 14, consumptions: [{ productId: "product-4", quantity: 0.06, unit: "pz" }, { productId: "product-6", quantity: 0.05, unit: "pz" }] }
    ],
    products: createDemoProducts(base),
    suppliers: createDemoSuppliers(),
    stockMovements: [],
    packages: [
      { id: "package-1", clientId: "client-3", serviceId: "service-3", name: "Pacchetto viso 5 sedute", totalSessions: 5, usedSessions: 2, price: 300, purchasedAt: isoDate(-35, base), expiresAt: isoDate(12, base), notes: "Sedute residue da programmare" },
      { id: "package-2", clientId: "client-5", serviceId: "service-4", name: "Pacchetto massaggi 4 sedute", totalSessions: 4, usedSessions: 3, price: 210, purchasedAt: isoDate(-70, base), expiresAt: isoDate(5, base), notes: "Ultima seduta in scadenza" },
      { id: "package-3", clientId: "client-2", serviceId: "service-5", name: "Semipermanente 3 sedute", totalSessions: 3, usedSessions: 3, price: 90, purchasedAt: isoDate(-65, base), expiresAt: isoDate(-2, base), notes: "Pacchetto concluso" },
      { id: "package-4", clientId: "client-6", serviceId: "service-5", name: "Manicure semipermanente 4 sedute", totalSessions: 4, usedSessions: 1, price: 120, purchasedAt: isoDate(-21, base), expiresAt: isoDate(60, base), notes: "Pacchetto demo Francesca" }
    ],
    appointments: [
      { id: "appointment-1", clientId: "client-1", serviceId: "service-1", date: isoDate(0, base), time: "09:30", status: "Confermato", notes: "", locationType: "centro", room: "Cabina 1", operatorName: "Giulia", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-2", clientId: "client-4", serviceId: "service-2", date: isoDate(0, base), time: "11:00", status: "Prenotato", notes: "Prima ceretta con noi", locationType: "centro", room: "Cabina 2", operatorName: "Martina", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-3", clientId: "client-3", serviceId: "service-3", date: isoDate(0, base), time: "15:30", status: "Prenotato", notes: "Usare linea lenitiva già testata", locationType: "centro", room: "Cabina 1", operatorName: "Giulia", address: "", travelBufferMinutes: 0, packageId: "package-1", packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-4", clientId: "client-2", serviceId: "service-5", date: isoDate(1, base), time: "10:00", status: "Confermato", notes: "", locationType: "centro", room: "Cabina 2", operatorName: "Martina", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-5", clientId: "client-1", serviceId: "service-2", date: isoDate(-28, base), time: "14:00", status: "Completato", notes: "", locationType: "centro", room: "Cabina 2", operatorName: "Martina", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: "demo-seed", productCostSnapshot: 3.21, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-6", clientId: "client-3", serviceId: "service-3", date: isoDate(-7, base), time: "16:00", status: "Completato", notes: "", locationType: "centro", room: "Cabina 1", operatorName: "Giulia", address: "", travelBufferMinutes: 0, packageId: "package-1", packageSessionDeductedAt: "demo-seed", stockDeductedAt: "demo-seed", productCostSnapshot: 3.64, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-7", clientId: "client-5", serviceId: "service-4", date: isoDate(-9, base), time: "12:00", status: "Non presentato", notes: "Da richiamare", locationType: "centro", room: "Cabina 1", operatorName: "Giulia", address: "", travelBufferMinutes: 0, packageId: "package-2", packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-8", clientId: "client-2", serviceId: "service-5", date: isoDate(-21, base), time: "10:30", status: "Completato", notes: "", locationType: "centro", room: "Cabina 2", operatorName: "Martina", address: "", travelBufferMinutes: 0, packageId: "package-3", packageSessionDeductedAt: "demo-seed", stockDeductedAt: "demo-seed", productCostSnapshot: 0.32, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-9", clientId: "client-4", serviceId: "service-6", date: isoDate(0, base), time: "12:30", status: "Confermato", notes: "Pedicure delicato, niente profumi intensi", locationType: "centro", room: "Cabina 4", operatorName: "Francesca", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-10", clientId: "client-6", serviceId: "service-5", date: isoDate(0, base), time: "16:00", status: "Confermato", notes: "Forma mandorla, colore latte. Preparare Cabina 4.", locationType: "centro", room: "Cabina 4", operatorName: "Francesca", address: "", travelBufferMinutes: 0, packageId: "package-4", packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" },
      { id: "appointment-11", clientId: "client-1", serviceId: "service-7", date: isoDate(0, base), time: "17:30", status: "Prenotato", notes: "Verificare sensibilità occhi", locationType: "centro", room: "Cabina 4", operatorName: "Francesca", address: "", travelBufferMinutes: 0, packageId: null, packageSessionDeductedAt: null, stockDeductedAt: null, productCostSnapshot: null, startedAt: null, issueReportedAt: null, issueNote: "" }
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
    const legacySeed = defaults.clients.find((item) => item.id === text(client.id));
    const replaceLegacyClient =
      (text(client.id) === "client-2" && text(client.name) === "Marco Bianchi") ||
      (text(client.id) === "client-4" && text(client.name) === "Luca Ferrari");
    return [{
      id: text(client.id, `client-migrated-${index + 1}`),
      name: replaceLegacyClient && legacySeed ? legacySeed.name : text(client.name),
      phone: text(client.phone),
      notes: replaceLegacyClient && legacySeed ? legacySeed.notes : text(client.notes),
      allergies: text(client.allergies, legacySeed?.allergies ?? ""),
      contraindications: text(client.contraindications, legacySeed?.contraindications ?? ""),
      healthNotes: text(client.healthNotes, legacySeed?.healthNotes ?? ""),
      preferences: text(client.preferences, legacySeed?.preferences ?? ""),
      nextRecallDate: /^\d{4}-\d{2}-\d{2}$/.test(text(client.nextRecallDate))
        ? text(client.nextRecallDate)
        : legacySeed?.nextRecallDate ?? null
    }];
  });
  const services = parsed.services.flatMap((item, index) => {
    const service = asRecord(item);
    if (!service || !text(service.name).trim()) return [];
    const legacySeed = defaults.services.find((item) => item.id === text(service.id));
    const replaceLegacyService =
      (text(service.id) === "service-1" && text(service.name) === "Taglio e piega") ||
      (text(service.id) === "service-2" && text(service.name) === "Colore completo") ||
      (text(service.id) === "service-4" && text(service.name) === "Barba premium");
    return [{
      id: text(service.id, `service-migrated-${index + 1}`),
      name: replaceLegacyService && legacySeed ? legacySeed.name : text(service.name),
      category: text(service.category, legacySeed?.category ?? "Estetica"),
      durationMinutes: replaceLegacyService && legacySeed
        ? legacySeed.durationMinutes
        : Math.max(5, Math.round(finiteNumber(service.durationMinutes, 60))),
      price: replaceLegacyService && legacySeed ? legacySeed.price : Math.max(0, finiteNumber(service.price, 0)),
      recallAfterDays:
        typeof service.recallAfterDays === "number" && service.recallAfterDays > 0
          ? Math.round(service.recallAfterDays)
          : legacySeed?.recallAfterDays ?? suggestedRecallDays(text(service.name)),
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
      locationType: ["centro", "studio", "domicilio"].includes(text(appointment.locationType))
        ? (text(appointment.locationType) as DemoAppointmentLocation)
        : "centro",
      room: text(appointment.room),
      operatorName: text(appointment.operatorName),
      address: text(appointment.address),
      travelBufferMinutes: Math.max(0, Math.min(180, Math.round(finiteNumber(appointment.travelBufferMinutes, 0)))),
      packageId: text(appointment.packageId) || null,
      packageSessionDeductedAt: text(appointment.packageSessionDeductedAt) || null,
      stockDeductedAt: text(appointment.stockDeductedAt) || (status === "Completato" ? "migrated-v2" : null),
      productCostSnapshot: typeof appointment.productCostSnapshot === "number" ? appointment.productCostSnapshot : null,
      startedAt: text(appointment.startedAt) || null,
      issueReportedAt: text(appointment.issueReportedAt) || null,
      issueNote: text(appointment.issueNote)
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
        const replaceLegacyProduct = Boolean(fallback) && [
          "Shampoo professionale 1L",
          "Colore biondo cenere",
          "Ossidante 20 volumi",
          "Olio barba"
        ].includes(text(product.name));
        return [{
          id,
          name: replaceLegacyProduct && fallback ? fallback.name : text(product.name),
          brand: replaceLegacyProduct && fallback ? fallback.brand : text(product.brand, fallback?.brand ?? ""),
          category: replaceLegacyProduct && fallback ? fallback.category : text(product.category, fallback?.category ?? "Generale"),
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
  const packages = Array.isArray(parsed.packages)
    ? parsed.packages.flatMap((item, index) => {
        const treatmentPackage = asRecord(item);
        if (
          !treatmentPackage ||
          !clientIds.has(text(treatmentPackage.clientId)) ||
          !serviceIds.has(text(treatmentPackage.serviceId))
        ) return [];
        const totalSessions = Math.max(1, Math.round(finiteNumber(treatmentPackage.totalSessions, 1)));
        return [{
          id: text(treatmentPackage.id, `package-migrated-${index + 1}`),
          clientId: text(treatmentPackage.clientId),
          serviceId: text(treatmentPackage.serviceId),
          name: text(treatmentPackage.name, "Pacchetto trattamenti"),
          totalSessions,
          usedSessions: Math.max(0, Math.min(totalSessions, Math.round(finiteNumber(treatmentPackage.usedSessions, 0)))),
          price: Math.max(0, finiteNumber(treatmentPackage.price, 0)),
          purchasedAt: /^\d{4}-\d{2}-\d{2}$/.test(text(treatmentPackage.purchasedAt)) ? text(treatmentPackage.purchasedAt) : isoDate(0),
          expiresAt: /^\d{4}-\d{2}-\d{2}$/.test(text(treatmentPackage.expiresAt)) ? text(treatmentPackage.expiresAt) : null,
          notes: text(treatmentPackage.notes)
        }];
      })
    : defaults.packages.filter(
        (treatmentPackage) => clientIds.has(treatmentPackage.clientId) && serviceIds.has(treatmentPackage.serviceId)
      );
  const packageIds = new Set(packages.map((treatmentPackage) => treatmentPackage.id));
  const mode =
    text(business?.mode) === "Estetista indipendente" ||
    ["Parrucchiere", "Barber shop"].includes(text(business?.type))
      ? "Estetista indipendente"
      : "Centro estetico";
  const workLocation = ["studio", "domicilio", "entrambi"].includes(text(business?.workLocation))
    ? (text(business?.workLocation) as DemoWorkLocation)
    : mode === "Centro estetico" ? "studio" : "entrambi";
  const stringList = (value: unknown, fallback: string[]) =>
    Array.isArray(value)
      ? [...new Set(value.flatMap((item) => text(item).trim() ? [text(item).trim()] : []))]
      : fallback;
  return {
    version: 6,
    introSeen: parsed.introSeen === true,
    demoRole: ["independent", "owner", "employee"].includes(text(parsed.demoRole))
      ? (text(parsed.demoRole) as DemoRole)
      : null,
    employeeName: text(parsed.employeeName, "Francesca").trim() || "Francesca",
    business: {
      name: text(business?.name, defaults.business.name) || defaults.business.name,
      mode,
      workLocation,
      openingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.openingTime)) ? text(business?.openingTime) : defaults.business.openingTime,
      closingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.closingTime)) ? text(business?.closingTime) : defaults.business.closingTime,
      defaultTravelBufferMinutes: Math.max(0, Math.min(180, Math.round(finiteNumber(business?.defaultTravelBufferMinutes, defaults.business.defaultTravelBufferMinutes)))),
      rooms: stringList(business?.rooms, defaults.business.rooms),
      operators: stringList(business?.operators, defaults.business.operators)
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
    packages,
    appointments: appointments.map((appointment) => ({
      ...appointment,
      packageId: appointment.packageId && packageIds.has(appointment.packageId) ? appointment.packageId : null
    }))
  };
}


export function shouldShowDemoIntro(state: Pick<DemoState, "introSeen">) {
  return !state.introSeen;
}

export function markDemoIntroSeen(state: DemoState): DemoState {
  return state.introSeen ? state : { ...state, introSeen: true };
}

export function clampDemoIntroStep(step: number) {
  if (!Number.isFinite(step)) return 0;
  return Math.max(0, Math.min(DEMO_INTRO_SLIDE_COUNT - 1, Math.trunc(step)));
}

export function demoRoleFromIntroChoice(choice: DemoIntroChoice): DemoRole {
  if (choice === "alone") return "independent";
  if (choice === "center") return "owner";
  return "employee";
}

export function suggestedRecallDays(serviceName: string): number | null {
  const name = serviceName.toLocaleLowerCase("it-IT");
  if (name.includes("semipermanente") || name.includes("manicure")) return 21;
  if (name.includes("ceretta") || name.includes("epilazione")) return 28;
  if (name.includes("laminazione") || name.includes("ciglia") || name.includes("sopracciglia")) return 42;
  if (name.includes("pulizia viso")) return 42;
  if (name.includes("pedicure")) return 35;
  if (name.includes("trattamento viso")) return 35;
  if (name.includes("massaggio")) return 30;
  if (name.includes("corpo")) return 14;
  return null;
}

export function addDaysIso(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return isoDate(0, value);
}

export function packageRemainingSessions(treatmentPackage: DemoTreatmentPackage) {
  return Math.max(0, treatmentPackage.totalSessions - treatmentPackage.usedSessions);
}

export type DemoPackageAlert = {
  treatmentPackage: DemoTreatmentPackage;
  kind: "in_scadenza" | "scaduto" | "esaurito";
  remainingSessions: number;
  daysToExpiry: number | null;
};

export function getDemoPackageAlerts(state: DemoState, today = isoDate(0), warningDays = 14): DemoPackageAlert[] {
  const todayMs = Date.parse(`${today}T12:00:00`);
  return state.packages.flatMap<DemoPackageAlert>((treatmentPackage) => {
    const remainingSessions = packageRemainingSessions(treatmentPackage);
    const daysToExpiry = treatmentPackage.expiresAt
      ? Math.floor((Date.parse(`${treatmentPackage.expiresAt}T12:00:00`) - todayMs) / 86_400_000)
      : null;
    if (remainingSessions === 0) return [{ treatmentPackage, kind: "esaurito" as const, remainingSessions, daysToExpiry }];
    if (daysToExpiry !== null && daysToExpiry < 0) return [{ treatmentPackage, kind: "scaduto" as const, remainingSessions, daysToExpiry }];
    if (daysToExpiry !== null && daysToExpiry <= warningDays) return [{ treatmentPackage, kind: "in_scadenza" as const, remainingSessions, daysToExpiry }];
    return [];
  }).sort((a, b) => (a.daysToExpiry ?? 999) - (b.daysToExpiry ?? 999));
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
    [client.name, client.phone, client.notes, client.allergies, client.contraindications, client.preferences].some((field) =>
      field.toLocaleLowerCase("it-IT").includes(normalized)
    )
  );
}

export function findDemoAppointmentConflict(
  state: DemoState,
  candidate: Pick<DemoAppointment, "date" | "time" | "serviceId"> &
    Partial<Pick<DemoAppointment, "room" | "operatorName" | "locationType" | "travelBufferMinutes">>,
  excludeAppointmentId?: string
) {
  const durationByService = new Map(state.services.map((service) => [service.id, service.durationMinutes]));
  const candidateDuration = durationByService.get(candidate.serviceId);
  if (!candidateDuration) return null;
  const candidateTravel = candidate.locationType === "domicilio" ? candidate.travelBufferMinutes ?? 0 : 0;
  const relevant = state.appointments.filter((appointment) => {
    if (state.business.mode !== "Centro estetico") return true;
    const sameRoom = Boolean(candidate.room && appointment.room && candidate.room === appointment.room);
    const sameOperator = Boolean(
      candidate.operatorName && appointment.operatorName && candidate.operatorName === appointment.operatorName
    );
    const unspecifiedResource = !candidate.room && !candidate.operatorName;
    const existingUnspecified = !appointment.room && !appointment.operatorName;
    return unspecifiedResource || existingUnspecified || sameRoom || sameOperator;
  });
  return findAppointmentConflict(
    relevant.map((appointment) => ({
      ...appointment,
      durationMinutes:
        (durationByService.get(appointment.serviceId) ?? 0) +
        (appointment.locationType === "domicilio" ? appointment.travelBufferMinutes : 0)
    })),
    { date: candidate.date, time: candidate.time, durationMinutes: candidateDuration + candidateTravel },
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
    activePackages: state.packages.filter((item) => packageRemainingSessions(item) > 0 && (!item.expiresAt || item.expiresAt >= today)).length,
    packageSessionsRemaining: state.packages.reduce((sum, item) => sum + packageRemainingSessions(item), 0),
    packageAlerts: getDemoPackageAlerts(state, today).length,
    packagesExpiringSoon: getDemoPackageAlerts(state, today).filter((item) => item.kind === "in_scadenza").length,
    packageValueSold: Math.round(state.packages.reduce((sum, item) => sum + item.price, 0) * 100) / 100,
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

export type DemoRecall = {
  client: DemoClient;
  reason: string;
  priority: number;
  dueDate: string | null;
  service: DemoService | null;
};
export function getDemoClientsToRecall(state: DemoState, today = isoDate(0), inactiveDays = 45): DemoRecall[] {
  const todayMs = Date.parse(`${today}T12:00:00`);
  return state.clients
    .flatMap<DemoRecall>((client) => {
      const appointments = state.appointments.filter((appointment) => appointment.clientId === client.id);
      const hasFuture = appointments.some(
        (appointment) =>
          appointment.date >= today &&
          (appointment.status === "Prenotato" || appointment.status === "Confermato")
      );
      if (hasFuture) return [];
      const noShow = appointments.some((appointment) => appointment.status === "Non presentato");
      if (noShow) return [{ client, reason: "Non si è presentata: richiamala per riprogrammare", priority: 5, dueDate: today, service: null }];
      if (client.nextRecallDate && client.nextRecallDate <= today) {
        return [{ client, reason: `Richiamo programmato per il ${client.nextRecallDate}`, priority: 4, dueDate: client.nextRecallDate, service: null }];
      }
      const completed = appointments
        .filter((appointment) => appointment.status === "Completato")
        .sort((a, b) => b.date.localeCompare(a.date));
      const last = completed[0];
      if (!last) return [{ client, reason: "Nessun trattamento completato registrato", priority: 1, dueDate: null, service: null }];
      const service = state.services.find((item) => item.id === last.serviceId) ?? null;
      const recallDays = service?.recallAfterDays ?? (service ? suggestedRecallDays(service.name) : null);
      if (recallDays) {
        const dueDate = addDaysIso(last.date, recallDays);
        if (dueDate <= today) {
          return [{
            client,
            reason: `${service?.name ?? "Trattamento"}: richiamo suggerito dopo ${recallDays} giorni`,
            priority: 3,
            dueDate,
            service
          }];
        }
      }
      const days = Math.floor((todayMs - Date.parse(`${last.date}T12:00:00`)) / 86_400_000);
      return days >= inactiveDays
        ? [{ client, reason: `Ultimo trattamento ${days} giorni fa`, priority: 2, dueDate: null, service }]
        : [];
    })
    .sort((a, b) => b.priority - a.priority || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.client.name.localeCompare(b.client.name, "it-IT"));
}

export function whatsappRecallUrl(recall: DemoRecall, businessName: string) {
  const phone = normalizeItalianPhone(recall.client.phone);
  if (phone.length < 10) return null;
  const serviceText = recall.service ? ` per ${recall.service.name.toLocaleLowerCase("it-IT")}` : "";
  const message = `Ciao ${recall.client.name.split(" ")[0]}, sono ${businessName}. È il momento giusto per programmare il prossimo appuntamento${serviceText}. Vuoi che ti proponga qualche disponibilità?`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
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
  if (
    appointment.status === "Completato" &&
    appointment.stockDeductedAt &&
    (!appointment.packageId || appointment.packageSessionDeductedAt)
  ) return state;
  if (appointment.status === "Annullato" || appointment.status === "Non presentato") {
    throw new Error("Non puoi completare un appuntamento annullato o non presentato.");
  }
  const service = state.services.find((item) => item.id === appointment.serviceId);
  if (!service) throw new Error("Servizio non trovato.");
  const treatmentPackage = appointment.packageId
    ? state.packages.find((item) => item.id === appointment.packageId)
    : undefined;
  if (appointment.packageId && !treatmentPackage) throw new Error("Pacchetto collegato non trovato.");
  if (treatmentPackage && !appointment.packageSessionDeductedAt) {
    if (treatmentPackage.clientId !== appointment.clientId || treatmentPackage.serviceId !== appointment.serviceId) {
      throw new Error("Il pacchetto non corrisponde a cliente e servizio dell’appuntamento.");
    }
    if (packageRemainingSessions(treatmentPackage) <= 0) throw new Error("Pacchetto esaurito: nessuna seduta residua.");
    if (treatmentPackage.expiresAt && treatmentPackage.expiresAt < appointment.date) {
      throw new Error("Pacchetto scaduto prima della data dell’appuntamento.");
    }
  }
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
    packages: treatmentPackage && !appointment.packageSessionDeductedAt
      ? next.packages.map((item) =>
          item.id === treatmentPackage.id ? { ...item, usedSessions: item.usedSessions + 1 } : item
        )
      : next.packages,
    appointments: next.appointments.map((item) =>
      item.id === appointmentId
        ? {
            ...item,
            status: "Completato",
            packageSessionDeductedAt: treatmentPackage
              ? item.packageSessionDeductedAt ?? now.toISOString()
              : item.packageSessionDeductedAt,
            stockDeductedAt: now.toISOString(),
            productCostSnapshot: plan.totalCost
          }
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
  const place = appointment.locationType === "domicilio"
    ? `a domicilio${appointment.address ? ` (${appointment.address})` : ""}`
    : `da ${businessName}`;
  const message = `Ciao ${client.name.split(" ")[0]}, ti ricordiamo l'appuntamento ${place} ${date} alle ${appointment.time} per ${service.name}. Se devi spostarlo, rispondi a questo messaggio. Grazie!`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function demoRolePermissions(role: DemoRole) {
  return {
    fullAgenda: role !== "employee",
    allClients: role !== "employee",
    centerStats: role !== "employee",
    fullInventory: role !== "employee",
    ownAppointmentsOnly: role === "employee",
    desktopManagement: role === "owner"
  };
}

export function getEmployeeAppointments(state: DemoState, operatorName: string, date = isoDate(0)) {
  const normalized = operatorName.trim().toLocaleLowerCase("it-IT");
  return state.appointments
    .filter(
      (appointment) =>
        appointment.date === date &&
        appointment.operatorName.trim().toLocaleLowerCase("it-IT") === normalized &&
        appointment.status !== "Annullato"
    )
    .sort((a, b) => a.time.localeCompare(b.time));
}

export function getNextEmployeeAppointment(
  state: DemoState,
  operatorName: string,
  now = new Date()
) {
  const today = isoDate(0, now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const open = getEmployeeAppointments(state, operatorName, today).filter(
    (appointment) => appointment.status === "Prenotato" || appointment.status === "Confermato"
  );
  return (
    open.find((appointment) => appointment.startedAt) ??
    open.find((appointment) => {
      const [hours, minutes] = appointment.time.split(":").map(Number);
      return hours * 60 + minutes >= currentMinutes;
    }) ??
    open[0] ??
    null
  );
}

export function employeeNotificationPreview(appointment: DemoAppointment, now = new Date(), minutesBefore = 5) {
  const [hours, minutes] = appointment.time.split(":").map(Number);
  const start = new Date(`${appointment.date}T12:00:00`);
  start.setHours(hours, minutes, 0, 0);
  const notifyAt = new Date(start.getTime() - minutesBefore * 60_000);
  return {
    notifyAt,
    notifyTime: `${String(notifyAt.getHours()).padStart(2, "0")}:${String(notifyAt.getMinutes()).padStart(2, "0")}`,
    minutesUntilStart: Math.round((start.getTime() - now.getTime()) / 60_000),
    minutesUntilNotification: Math.round((notifyAt.getTime() - now.getTime()) / 60_000),
    isDue: now >= notifyAt && now < start
  };
}

export function startDemoAppointment(state: DemoState, appointmentId: string, now = new Date()): DemoState {
  const appointment = state.appointments.find((item) => item.id === appointmentId);
  if (!appointment) throw new Error("Appuntamento non trovato.");
  if (appointment.startedAt) return state;
  if (appointment.status !== "Prenotato" && appointment.status !== "Confermato") {
    throw new Error("Puoi iniziare solo un appuntamento prenotato o confermato.");
  }
  return {
    ...state,
    appointments: state.appointments.map((item) =>
      item.id === appointmentId ? { ...item, status: "Confermato", startedAt: now.toISOString() } : item
    )
  };
}

export function reportDemoAppointmentIssue(
  state: DemoState,
  appointmentId: string,
  issueNote: string,
  now = new Date()
): DemoState {
  const appointment = state.appointments.find((item) => item.id === appointmentId);
  if (!appointment) throw new Error("Appuntamento non trovato.");
  const note = issueNote.trim();
  if (!note) throw new Error("Descrivi il problema o il ritardo.");
  return {
    ...state,
    appointments: state.appointments.map((item) =>
      item.id === appointmentId
        ? { ...item, issueReportedAt: now.toISOString(), issueNote: note }
        : item
    )
  };
}

export function isDemoModeEnabled(value: string | null = process.env.NEXT_PUBLIC_DEMO_MODE ?? null) {
  return value === "true";
}
