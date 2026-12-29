export type DemoClient = { id: string; name: string; phone: string; notes: string };
export type DemoService = { id: string; name: string; durationMinutes: number; price: number };
export type DemoAppointmentStatus = "Prenotato" | "Confermato" | "Completato" | "Annullato";
export type DemoAppointment = {
  id: string;
  clientId: string;
  serviceId: string;
  date: string;
  time: string;
  status: DemoAppointmentStatus;
};
export type DemoState = {
  clients: DemoClient[];
  services: DemoService[];
  appointments: DemoAppointment[];
};

export const DEMO_STORAGE_KEY = "novabeauty-demo-v1";

function isoDate(offsetDays: number, base = new Date()) {
  const date = new Date(base);
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function createDemoState(base = new Date()): DemoState {
  return {
    clients: [
      { id: "client-1", name: "Giulia Romano", phone: "333 123 4567", notes: "Preferisce appuntamenti al mattino" },
      { id: "client-2", name: "Marco Bianchi", phone: "340 987 6543", notes: "Barba e capelli ogni 3 settimane" },
      { id: "client-3", name: "Sara Conti", phone: "347 555 0198", notes: "Pelle sensibile" },
      { id: "client-4", name: "Luca Ferrari", phone: "328 444 2211", notes: "Nuovo cliente" }
    ],
    services: [
      { id: "service-1", name: "Taglio e piega", durationMinutes: 60, price: 45 },
      { id: "service-2", name: "Colore completo", durationMinutes: 120, price: 85 },
      { id: "service-3", name: "Trattamento viso", durationMinutes: 75, price: 65 },
      { id: "service-4", name: "Barba premium", durationMinutes: 45, price: 30 }
    ],
    appointments: [
      { id: "appointment-1", clientId: "client-1", serviceId: "service-1", date: isoDate(0, base), time: "09:30", status: "Confermato" },
      { id: "appointment-2", clientId: "client-2", serviceId: "service-4", date: isoDate(0, base), time: "11:00", status: "Prenotato" },
      { id: "appointment-3", clientId: "client-3", serviceId: "service-3", date: isoDate(0, base), time: "15:30", status: "Prenotato" },
      { id: "appointment-4", clientId: "client-4", serviceId: "service-1", date: isoDate(1, base), time: "10:00", status: "Confermato" },
      { id: "appointment-5", clientId: "client-1", serviceId: "service-2", date: isoDate(-2, base), time: "14:00", status: "Completato" },
      { id: "appointment-6", clientId: "client-3", serviceId: "service-3", date: isoDate(-5, base), time: "16:00", status: "Completato" }
    ]
  };
}

export function parseDemoState(value: string | null): DemoState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<DemoState>;
    if (!Array.isArray(parsed.clients) || !Array.isArray(parsed.services) || !Array.isArray(parsed.appointments)) {
      return null;
    }
    return parsed as DemoState;
  } catch {
    return null;
  }
}

export function calculateDemoStats(state: DemoState, today = isoDate(0)) {
  const priceByService = new Map(state.services.map((service) => [service.id, service.price]));
  const active = state.appointments.filter((appointment) => appointment.status !== "Annullato");
  const completed = active.filter((appointment) => appointment.status === "Completato");
  const revenue = completed.reduce(
    (total, appointment) => total + (priceByService.get(appointment.serviceId) ?? 0),
    0
  );
  return {
    todayAppointments: active.filter((appointment) => appointment.date === today).length,
    totalClients: state.clients.length,
    completedAppointments: completed.length,
    revenue,
    averageTicket: completed.length ? revenue / completed.length : 0
  };
}

export function isDemoModeEnabled(value: string | null = process.env.NEXT_PUBLIC_DEMO_MODE ?? null) {
  return value === "true";
}
