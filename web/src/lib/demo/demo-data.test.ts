import { describe, expect, it } from "vitest";
import {
  adjustDemoStock,
  applyDemoInventoryCount,
  calculateDemoStats,
  completeDemoAppointment,
  demoRolePermissions,
  employeeNotificationPreview,
  clampDemoIntroStep,
  demoRoleFromIntroChoice,
  markDemoIntroSeen,
  shouldShowDemoIntro,
  createDemoState,
  findDemoAppointmentConflict,
  getDemoClientsToRecall,
  getDemoPackageAlerts,
  getEmployeeAppointments,
  getNextEmployeeAppointment,
  getNextDemoAppointment,
  packageRemainingSessions,
  reportDemoAppointmentIssue,
  isDemoModeEnabled,
  migrateDemoState,
  parseDemoState,
  searchDemoClients,
  startDemoAppointment,
  suggestedRecallDays,
  whatsappRecallUrl,
  whatsappReminderUrl
} from "./demo-data";

describe("demo Beauty&Souls", () => {
  it("crea dati locali coerenti e calcola statistiche utili", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const stats = calculateDemoStats(state, "2026-12-29");
    expect(stats.todayAppointments).toBe(6);
    expect(stats.totalClients).toBe(6);
    expect(stats.completedAppointments).toBe(3);
    expect(stats.revenue).toBe(150);
    expect(stats.averageTicket).toBe(50);
    expect(stats.expectedToday).toBe(300);
    expect(stats.noShowCount).toBe(1);
    expect(stats.lowStockCount).toBe(4);
    expect(stats.packageSessionsRemaining).toBe(7);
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
    expect(migrated?.version).toBe(6);
    expect(migrated?.introSeen).toBe(false);
    expect(shouldShowDemoIntro(migrated!)).toBe(true);
    expect(migrated?.clients[0].name).toBe("Anna Verdi");
    expect(migrated?.appointments[0].notes).toBe("");
    expect(migrated?.products.length).toBeGreaterThan(0);
    expect(migrated?.onboardingCompleted).toBe(false);
  });

  it("migra v2/v3/v4 a v5 preservando dati e normalizzando il vecchio seed non estetico", () => {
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
    expect(migrated?.version).toBe(6);
    expect(migrated?.introSeen).toBe(false);
    expect(shouldShowDemoIntro(migrated!)).toBe(true);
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
    expect(getNextDemoAppointment(state, "2026-12-29", "12:00")?.id).toBe("appointment-9");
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

  it("filtra la giornata Francesca, trova le 16:00 in Cabina 4 e limita i permessi dipendente", () => {
    const state = createDemoState(new Date("2026-12-29T15:50:00"));
    const appointments = getEmployeeAppointments(state, "Francesca", "2026-12-29");
    expect(appointments.map((item) => item.id)).toEqual(["appointment-9", "appointment-10", "appointment-11"]);
    expect(appointments.every((item) => item.operatorName === "Francesca")).toBe(true);
    const next = getNextEmployeeAppointment(state, "Francesca", new Date("2026-12-29T15:50:00"));
    expect(next?.id).toBe("appointment-10");
    expect(next?.time).toBe("16:00");
    expect(next?.room).toBe("Cabina 4");
    expect(state.services.find((item) => item.id === next?.serviceId)?.name).toBe("Manicure semipermanente");
    expect(demoRolePermissions("employee")).toMatchObject({
      ownAppointmentsOnly: true,
      allClients: false,
      centerStats: false,
      fullInventory: false,
      desktopManagement: false
    });
    expect(demoRolePermissions("owner").desktopManagement).toBe(true);
    expect(demoRolePermissions("independent").fullAgenda).toBe(true);
  });

  it("prepara notifica 15:55 e gestisce inizio, segnalazione e completamento senza doppio scarico", () => {
    const state = createDemoState(new Date("2026-12-29T15:55:00"));
    const appointment = state.appointments.find((item) => item.id === "appointment-10")!;
    const notification = employeeNotificationPreview(appointment, new Date("2026-12-29T15:55:00"));
    expect(notification.notifyTime).toBe("15:55");
    expect(notification.minutesUntilStart).toBe(5);
    expect(notification.isDue).toBe(true);

    const started = startDemoAppointment(state, "appointment-10", new Date("2026-12-29T16:00:00"));
    expect(started.appointments.find((item) => item.id === "appointment-10")?.startedAt).toBeTruthy();
    expect(startDemoAppointment(started, "appointment-10")).toBe(started);

    const reported = reportDemoAppointmentIssue(started, "appointment-10", "Cliente in ritardo di 10 minuti");
    expect(reported.appointments.find((item) => item.id === "appointment-10")?.issueNote).toContain("ritardo");

    const completed = completeDemoAppointment(reported, "appointment-10", new Date("2026-12-29T17:00:00"));
    expect(completed.packages.find((item) => item.id === "package-4")?.usedSessions).toBe(2);
    expect(completed.products.find((item) => item.id === "product-7")?.quantity).toBe(2.96);
    expect(completeDemoAppointment(completed, "appointment-10")).toBe(completed);
  });

  it("migra v4 a v6 preservando agenda, ruolo e intro da vedere", () => {
    const v4 = {
      ...createDemoState(new Date("2026-12-29T12:00:00")),
      version: 4,
      demoRole: undefined,
      employeeName: undefined,
      appointments: createDemoState(new Date("2026-12-29T12:00:00")).appointments.map((appointment) => {
        const legacy = { ...appointment } as Record<string, unknown>;
        delete legacy.startedAt;
        delete legacy.issueReportedAt;
        delete legacy.issueNote;
        return legacy;
      })
    };
    const migrated = migrateDemoState(v4);
    expect(migrated?.version).toBe(6);
    expect(migrated?.introSeen).toBe(false);
    expect(shouldShowDemoIntro(migrated!)).toBe(true);
    expect(migrated?.demoRole).toBeNull();
    expect(migrated?.employeeName).toBe("Francesca");
    expect(migrated?.appointments.find((item) => item.id === "appointment-10")?.room).toBe("Cabina 4");
    expect(migrated?.appointments[0].startedAt).toBeNull();
  });

  it("gestisce intro, scelta ruolo e flag visto senza perdere dati", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    expect(state.version).toBe(6);
    expect(shouldShowDemoIntro(state)).toBe(true);
    expect(clampDemoIntroStep(-2)).toBe(0);
    expect(clampDemoIntroStep(1)).toBe(1);
    expect(clampDemoIntroStep(99)).toBe(2);
    expect(demoRoleFromIntroChoice("alone")).toBe("independent");
    expect(demoRoleFromIntroChoice("center")).toBe("owner");
    expect(demoRoleFromIntroChoice("employee")).toBe("employee");
    const seen = markDemoIntroSeen({ ...state, demoRole: "owner" });
    expect(seen.introSeen).toBe(true);
    expect(seen.demoRole).toBe("owner");
    expect(seen.appointments).toBe(state.appointments);
    expect(markDemoIntroSeen(seen)).toBe(seen);
    expect(migrateDemoState({ ...state, version: 5, introSeen: undefined, demoRole: "employee" })?.introSeen).toBe(false);
    expect(migrateDemoState({ ...seen, version: 6 })?.introSeen).toBe(true);
  });

  it("abilita la demo solo con flag esplicito", () => {
    expect(isDemoModeEnabled("true")).toBe(true);
    expect(isDemoModeEnabled("false")).toBe(false);
    expect(isDemoModeEnabled(null)).toBe(false);
  });
});
