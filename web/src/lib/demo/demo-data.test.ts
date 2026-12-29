import { describe, expect, it } from "vitest";
import {
  adjustDemoStock,
  applyDemoInventoryCount,
  calculateDemoStats,
  completeDemoAppointment,
  createDemoState,
  findDemoAppointmentConflict,
  getDemoClientsToRecall,
  getNextDemoAppointment,
  isDemoModeEnabled,
  migrateDemoState,
  parseDemoState,
  searchDemoClients,
  whatsappReminderUrl
} from "./demo-data";

describe("demo NovaBeauty", () => {
  it("crea dati locali coerenti e calcola statistiche utili", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const stats = calculateDemoStats(state, "2026-12-29");
    expect(stats.todayAppointments).toBe(3);
    expect(stats.totalClients).toBe(5);
    expect(stats.completedAppointments).toBe(2);
    expect(stats.revenue).toBe(150);
    expect(stats.averageTicket).toBe(75);
    expect(stats.expectedToday).toBe(140);
    expect(stats.noShowCount).toBe(1);
    expect(stats.lowStockCount).toBe(4);
    expect(stats.topService?.count).toBe(1);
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
    expect(migrated?.version).toBe(3);
    expect(migrated?.clients[0].name).toBe("Anna Verdi");
    expect(migrated?.appointments[0].notes).toBe("");
    expect(migrated?.products.length).toBeGreaterThan(0);
    expect(migrated?.onboardingCompleted).toBe(false);
  });

  it("migra v2 a v3 preservando prodotti e aggiungendo fornitori/movimenti", () => {
    const v2 = createDemoState(new Date("2026-12-29T12:00:00")) as unknown as Record<string, unknown>;
    v2.version = 2;
    delete v2.suppliers;
    delete v2.stockMovements;
    const migrated = migrateDemoState(v2);
    expect(migrated?.version).toBe(3);
    expect(migrated?.products).toHaveLength(6);
    expect(migrated?.suppliers.length).toBeGreaterThan(0);
    expect(migrated?.stockMovements).toEqual([]);
    expect(migrated?.services[1].consumptions).toHaveLength(2);
  });

  it("completa scaricando ricetta una sola volta e blocca giacenza insufficiente", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const completed = completeDemoAppointment(state, "appointment-2", new Date("2026-12-29T12:00:00"));
    expect(completed.appointments.find((item) => item.id === "appointment-2")?.status).toBe("Completato");
    expect(completed.products.find((item) => item.id === "product-4")?.quantity).toBe(7.95);
    expect(completed.stockMovements).toHaveLength(1);
    expect(completeDemoAppointment(completed, "appointment-2")).toBe(completed);
    expect(() => completeDemoAppointment(state, "appointment-3")).toThrow(/Giacenza insufficiente/);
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

  it("previene conflitti in base alla durata e consente lo spostamento", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    expect(
      findDemoAppointmentConflict(state, { date: "2026-12-29", time: "10:15", serviceId: "service-4" })?.id
    ).toBe("appointment-1");
    expect(
      findDemoAppointmentConflict(
        state,
        { date: "2026-12-29", time: "10:15", serviceId: "service-4" },
        "appointment-1"
      )
    ).toBeNull();
  });

  it("trova prossimo appuntamento, clienti da richiamare e ricerca", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    expect(getNextDemoAppointment(state, "2026-12-29", "12:00")?.id).toBe("appointment-3");
    expect(getDemoClientsToRecall(state, "2026-12-29")[0].client.id).toBe("client-5");
    expect(searchDemoClients(state.clients, "pelle")[0].id).toBe("client-3");
    expect(searchDemoClients(state.clients, "340")[0].id).toBe("client-2");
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
    expect(decodeURIComponent(url ?? "")).toContain("Taglio e piega");
  });

  it("abilita la demo solo con flag esplicito", () => {
    expect(isDemoModeEnabled("true")).toBe(true);
    expect(isDemoModeEnabled("false")).toBe(false);
    expect(isDemoModeEnabled(null)).toBe(false);
  });
});
