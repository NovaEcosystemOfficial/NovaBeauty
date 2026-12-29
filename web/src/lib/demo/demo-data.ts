import { findAppointmentConflict } from "@/lib/scheduling/appointment-conflicts";

export type DemoClient = { id: string; name: string; phone: string; notes: string };
export type DemoService = { id: string; name: string; durationMinutes: number; price: number };
export type DemoProduct = {
  id: string;
  name: string;
  quantity: number;
  threshold: number;
  unit: string;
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
};
export type DemoBusiness = {
  name: string;
  type: "Centro estetico" | "Parrucchiere" | "Barber shop";
  openingTime: string;
  closingTime: string;
};
export type DemoState = {
  version: 2;
  business: DemoBusiness;
  onboardingCompleted: boolean;
  clients: DemoClient[];
  services: DemoService[];
  products: DemoProduct[];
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

export function createDemoProducts(): DemoProduct[] {
  return [
    { id: "product-1", name: "Shampoo professionale 1L", quantity: 6, threshold: 3, unit: "pz" },
    { id: "product-2", name: "Colore biondo cenere", quantity: 2, threshold: 4, unit: "tubetti" },
    { id: "product-3", name: "Olio barba", quantity: 8, threshold: 3, unit: "pz" },
    { id: "product-4", name: "Maschera viso idratante", quantity: 1, threshold: 3, unit: "pz" }
  ];
}

export function createDemoState(base = new Date()): DemoState {
  return {
    version: 2,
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
      { id: "service-1", name: "Taglio e piega", durationMinutes: 60, price: 45 },
      { id: "service-2", name: "Colore completo", durationMinutes: 120, price: 85 },
      { id: "service-3", name: "Trattamento viso", durationMinutes: 75, price: 65 },
      { id: "service-4", name: "Barba premium", durationMinutes: 45, price: 30 }
    ],
    products: createDemoProducts(),
    appointments: [
      { id: "appointment-1", clientId: "client-1", serviceId: "service-1", date: isoDate(0, base), time: "09:30", status: "Confermato", notes: "" },
      { id: "appointment-2", clientId: "client-2", serviceId: "service-4", date: isoDate(0, base), time: "11:00", status: "Prenotato", notes: "" },
      { id: "appointment-3", clientId: "client-3", serviceId: "service-3", date: isoDate(0, base), time: "15:30", status: "Prenotato", notes: "Test patch già effettuato" },
      { id: "appointment-4", clientId: "client-4", serviceId: "service-1", date: isoDate(1, base), time: "10:00", status: "Confermato", notes: "" },
      { id: "appointment-5", clientId: "client-1", serviceId: "service-2", date: isoDate(-2, base), time: "14:00", status: "Completato", notes: "" },
      { id: "appointment-6", clientId: "client-3", serviceId: "service-3", date: isoDate(-5, base), time: "16:00", status: "Completato", notes: "" },
      { id: "appointment-7", clientId: "client-5", serviceId: "service-3", date: isoDate(-9, base), time: "12:00", status: "Non presentato", notes: "Da richiamare" }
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
      price: Math.max(0, finiteNumber(service.price, 0))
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
      notes: text(appointment.notes)
    }];
  });
  const products = Array.isArray(parsed.products)
    ? parsed.products.flatMap((item, index) => {
        const product = asRecord(item);
        if (!product || !text(product.name).trim()) return [];
        return [{
          id: text(product.id, `product-migrated-${index + 1}`),
          name: text(product.name),
          quantity: Math.max(0, Math.round(finiteNumber(product.quantity, 0))),
          threshold: Math.max(0, Math.round(finiteNumber(product.threshold, 1))),
          unit: text(product.unit, "pz") || "pz"
        }];
      })
    : createDemoProducts();
  const businessType = ["Centro estetico", "Parrucchiere", "Barber shop"].includes(text(business?.type))
    ? (text(business?.type) as DemoBusiness["type"])
    : defaults.business.type;
  return {
    version: 2,
    business: {
      name: text(business?.name, defaults.business.name) || defaults.business.name,
      type: businessType,
      openingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.openingTime)) ? text(business?.openingTime) : defaults.business.openingTime,
      closingTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(text(business?.closingTime)) ? text(business?.closingTime) : defaults.business.closingTime
    },
    onboardingCompleted: parsed.onboardingCompleted === true,
    clients,
    services,
    products,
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
  const product = state.products.find((item) => item.id === productId);
  if (!product || !Number.isInteger(delta) || delta === 0 || product.quantity + delta < 0) return null;
  return {
    ...state,
    products: state.products.map((item) =>
      item.id === productId ? { ...item, quantity: item.quantity + delta } : item
    )
  };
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
