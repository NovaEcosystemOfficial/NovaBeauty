import { describe, expect, it } from "vitest";
import { calculateDemoStats, createDemoState, isDemoModeEnabled, parseDemoState } from "./demo-data";

describe("demo NovaBeauty", () => {
  it("crea dati locali coerenti e calcola le statistiche", () => {
    const state = createDemoState(new Date("2026-12-29T12:00:00"));
    const stats = calculateDemoStats(state, "2026-12-29");
    expect(stats.todayAppointments).toBe(3);
    expect(stats.totalClients).toBe(4);
    expect(stats.completedAppointments).toBe(2);
    expect(stats.revenue).toBe(150);
    expect(stats.averageTicket).toBe(75);
  });

  it("rifiuta dati salvati non validi", () => {
    expect(parseDemoState("non-json")).toBeNull();
    expect(parseDemoState('{"clients":[]}')).toBeNull();
  });

  it("abilita la demo solo con flag esplicito", () => {
    expect(isDemoModeEnabled("true")).toBe(true);
    expect(isDemoModeEnabled("false")).toBe(false);
    expect(isDemoModeEnabled(null)).toBe(false);
  });
});
