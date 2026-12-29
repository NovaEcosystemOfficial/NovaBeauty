import { describe, expect, it } from "vitest";
import {
  adjustDemoStock,
  applyDemoInventoryCount,
  calculateDemoStats,
  completeDemoAppointment,
  createDemoState,
  findDemoAppointmentConflict,
  getDemoClientsToRecall,
  getDemoPackageAlerts,
  getNextDemoAppointment,
  packageRemainingSessions,
  isDemoModeEnabled,
  migrateDemoState,
  parseDemoState,
  searchDemoClients,
  suggestedRecallDays,
  whatsappRecallUrl,
  whatsappReminderUrl
} from "./demo-data";

describe("demo NovaBeauty", () => {
  it("crea dati locali coerenti e calcola statistiche utili", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const stats = calculateDemoStats(state, "2026-12-29");
    expect(stats.todayAppointments).toBe(3);
    expect(stats.totalClients).toBe(5);
    expect(stats.completedAppointments).toBe(3);
    expect(stats.revenue).toBe(150);
    expect(stats.averageTicket).toBe(50);
    expect(stats.expectedToday).toBe(170);
    expect(stats.noShowCount).toBe(1);
    expect(stats.lowStockCount).toBe(4);
    expect(stats.packageSessionsRemaining).toBe(4);
    expect(stats.packagesExpiringSoon).toBe(2);
    expect(stats.topService?.count).toBe(1);
    expect(state.services.map((service) => service.name)).toEqual(expect.arrayContaining([
      "Ceretta completa",
      "Pulizia viso",
      "Manicure semipermanente",
      "Laminazione ciglia"
    ]));
    expect(JSON.stringify(state).toLocaleLowerCase("it-IT")).not.toMatch(/barba|parrucch|taglio e piega|colore completo/);
  });

  it("migra i dati demo v1 preservando clienti e appuntamenti", () => {
    const v1 = {
      clients: [{ id: "c1", name: "Anna Verdi", phone: "3330001111", notes: "VIP" }],
      services: [{ id: "s1", name: "Piega", durationMinutes: 45, price: 35 }],
      appointments: [
        { id: "a1", clientId: "c1", serviceId: "s1", date: "2026-12-30", time: "10:00", status: "Confermato" }
      ]
    };
    const migrated = migrateDemoState(v1);
    expect(migrated?.version).toBe(4);
    expect(migrated?.clients[0].name).toBe("Anna Verdi");
    expect(migrated?.appointments[0].notes).toBe("");
    expect(migrated?.products.length).toBeGreaterThan(0);
    expect(migrated?.onboardingCompleted).toBe(false);
  });

  it("migra v2/v3 a v4 preservando dati e normalizzando il vecchio seed non estetico", () => {
    const v3 = {
      version: 3,
      business: { name: "Studio Fabio", type: "Barber shop", openingTime: "09:00", closingTime: "19:00" },
      onboardingCompleted: true,
      clients: [
        { id: "client-2", name: "Marco Bianchi", phone: "3400000000", notes: "Barba e capelli" },
        { id: "custom", name: "Anna Verdi", phone: "3330001111", notes: "VIP" }
      ],
      services: [
        { id: "service-2", name: "Colore completo", durationMinutes: 120, price: 85, consumptions: [{ productId: "product-2", quantity: 1 }] },
        { id: "custom-service", name: "Trattamento personalizzato", durationMinutes: 50, price: 60, consumptions: [] }
      ],
      products: [
        { id: "product-2", name: "Colore biondo cenere", brand: "Chroma", category: "Colore", quantity: 7, threshold: 2, targetQuantity: 10, unit: "tubetti", purchasePrice: 8, salePrice: 0, supplierId: null, expiryDate: null, barcode: "123" }
      ],
      suppliers: [],
      stockMovements: [],
      appointments: [
        { id: "a1", clientId: "custom", serviceId: "custom-service", date: "2026-12-30", time: "10:00", status: "Confermato", notes: "Da conservare" }
      ]
    };
    const migrated = migrateDemoState(v3);
    expect(migrated?.version).toBe(4);
    expect(migrated?.business.mode).toBe("Estetista indipendente");
    expect(migrated?.business.workLocation).toBe("entrambi");
    expect(migrated?.clients[0].name).toBe("Francesca Bianchi");
    expect(migrated?.clients[1].name).toBe("Anna Verdi");
    expect(migrated?.services[0].name).toBe("Ceretta completa");
    expect(migrated?.services[1].name).toBe("Trattamento personalizzato");
    expect(migrated?.products[0].name).toContain("Cera");
    expect(migrated?.products[0].quantity).toBe(7);
    expect(migrated?.appointments[0].notes).toBe("Da conservare");
    expect(migrated?.packages).toEqual([]);
  });

  it("completa scaricando ricetta una sola volta e blocca giacenza insufficiente", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const completed = completeDemoAppointment(state, "appointment-2", new Date("2026-12-29T12:00:00"));
    expect(completed.appointments.find((item) => item.id === "appointment-2")?.status).toBe("Completato");
    expect(completed.products.find((item) => item.id === "product-2")?.quantity).toBe(1.75);
    expect(completed.products.find((item) => item.id === "product-3")?.quantity).toBe(216);
    expect(completed.stockMovements).toHaveLength(2);
    expect(completeDemoAppointment(completed, "appointment-2")).toBe(completed);
    const insufficient = {
      ...state,
      products: state.products.map((product) => product.id === "product-5" ? { ...product, quantity: 0 } : product)
    };
    expect(() => completeDemoAppointment(insufficient, "appointment-3")).toThrow(/Giacenza insufficiente/);
  });

  it("applica inventario rapido con correzioni tracciate", () => {
    const state = createDemoState();
    const counted = applyDemoInventoryCount(state, { "product-1": 4, "product-2": 2 });
    expect(counted.products[0].quantity).toBe(4);
    expect(counted.stockMovements).toHaveLength(1);
    expect(counted.stockMovements[0].kind).toBe("correzione_inventario");
  });

  it("rifiuta dati salvati non validi", () => {
    expect(parseDemoState("non-json")).toBeNull();
    expect(parseDemoState('{"clients":[]}')).toBeNull();
  });

  it("previene conflitti per cabina/operatrice e include lo spostamento a domicilio", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    expect(
      findDemoAppointmentConflict(state, {
        date: "2026-12-29",
        time: "10:15",
        serviceId: "service-4",
        room: "Cabina 1",
        operatorName: "Martina",
        locationType: "centro"
      })?.id
    ).toBe("appointment-1");
    expect(
      findDemoAppointmentConflict(state, {
        date: "2026-12-29",
        time: "10:15",
        serviceId: "service-4",
        room: "Cabina 3",
        operatorName: "Sara",
        locationType: "centro"
      })
    ).toBeNull();
    const independent = {
      ...state,
      business: { ...state.business, mode: "Estetista indipendente" as const, workLocation: "entrambi" as const },
      appointments: state.appointments.map((appointment) =>
        appointment.id === "appointment-1"
          ? { ...appointment, locationType: "domicilio" as const, room: "", operatorName: "", travelBufferMinutes: 30 }
          : appointment
      )
    };
    expect(
      findDemoAppointmentConflict(independent, {
        date: "2026-12-29",
        time: "10:45",
        serviceId: "service-4",
        locationType: "studio",
        travelBufferMinutes: 0
      })?.id
    ).toBe("appointment-1");
    expect(
      findDemoAppointmentConflict(independent, {
        date: "2026-12-29",
        time: "11:00",
        serviceId: "service-4",
        locationType: "studio",
        travelBufferMinutes: 0
      }, "appointment-2")
    ).toBeNull();
  });

  it("trova prossimo appuntamento, clienti da richiamare e ricerca", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    expect(getNextDemoAppointment(state, "2026-12-29", "12:00")?.id).toBe("appointment-3");
    expect(getDemoClientsToRecall(state, "2026-12-29")[0].client.id).toBe("client-5");
    expect(searchDemoClients(state.clients, "profumi intensi")[0].id).toBe("client-3");
    expect(searchDemoClients(state.clients, "340")[0].id).toBe("client-2");
    expect(getDemoClientsToRecall(state, "2026-12-29").map((item) => item.client.id)).toContain("client-5");
  });

  it("gestisce carico e scarico senza quantità negative", () => {
    const state = createDemoState();
    expect(adjustDemoStock(state, "product-2", 3)?.products[1].quantity).toBe(5);
    expect(adjustDemoStock(state, "product-2", -3)).toBeNull();
  });

  it("prepara un promemoria WhatsApp senza inviarlo", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const url = whatsappReminderUrl(
      state.clients[0],
      state.appointments[0],
      state.services[0],
      state.business.name
    );
    expect(url).toContain("https://wa.me/393331234567?text=");
    expect(decodeURIComponent(url ?? "")).toContain("Pulizia viso");
  });

  it("scala una seduta pacchetto una sola volta e segnala scadenze/esaurimento", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const completed = completeDemoAppointment(state, "appointment-3", new Date("2026-12-29T16:00:00"));
    const treatmentPackage = completed.packages.find((item) => item.id === "package-1");
    expect(treatmentPackage?.usedSessions).toBe(3);
    expect(treatmentPackage && packageRemainingSessions(treatmentPackage)).toBe(2);
    expect(completeDemoAppointment(completed, "appointment-3")).toBe(completed);
    expect(getDemoPackageAlerts(state, "2026-12-29").map((item) => item.kind)).toEqual(
      expect.arrayContaining(["in_scadenza", "esaurito"])
    );
    const exhausted = {
      ...state,
      appointments: state.appointments.map((appointment) =>
        appointment.id === "appointment-4" ? { ...appointment, packageId: "package-3" } : appointment
      )
    };
    expect(() => completeDemoAppointment(exhausted, "appointment-4")).toThrow(/non corrisponde|esaurito/);
  });

  it("suggerisce richiami estetici e prepara WhatsApp manuale", () => {
    expect(suggestedRecallDays("Manicure semipermanente")).toBe(21);
    expect(suggestedRecallDays("Ceretta completa")).toBe(28);
    expect(suggestedRecallDays("Laminazione ciglia")).toBe(42);
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const withoutFutureBooking = {
      ...state,
      appointments: state.appointments.filter((appointment) => appointment.id !== "appointment-4")
    };
    const recall = getDemoClientsToRecall(withoutFutureBooking, "2026-12-29").find((item) => item.client.id === "client-2");
    expect(recall?.reason).toMatch(/Richiamo programmato|Manicure semipermanente/);
    const url = recall ? whatsappRecallUrl(recall, state.business.name) : null;
    expect(url).toContain("https://wa.me/393409876543?text=");
    expect(decodeURIComponent(url ?? "")).toContain("prossimo appuntamento");
  });

  it("abilita la demo solo con flag esplicito", () => {
    expect(isDemoModeEnabled("true")).toBe(true);
    expect(isDemoModeEnabled("false")).toBe(false);
    expect(isDemoModeEnabled(null)).toBe(false);
  });
});
