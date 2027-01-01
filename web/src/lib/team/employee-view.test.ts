import { describe, expect, it } from "vitest";
import {
  EMPLOYEE_POLL_INTERVAL_MS,
  EMPLOYEE_TAB_CHANGE_EVENT,
  capitalizeDisplayName,
  dedupeAppointments,
  employeeNavigation,
  findNewAppointmentIds,
  parseEmployeeTab,
  shouldPollEmployeeAgenda
} from "./employee-view";

describe("employee view", () => {
  it("polling leggero solo con app visibile e online", () => {
    expect(EMPLOYEE_POLL_INTERVAL_MS).toBe(20_000);
    expect(shouldPollEmployeeAgenda({ visibilityState: "visible", online: true })).toBe(true);
    expect(shouldPollEmployeeAgenda({ visibilityState: "hidden", online: true })).toBe(false);
    expect(shouldPollEmployeeAgenda({ visibilityState: "visible", online: false })).toBe(false);
  });

  it("navigazione dipendente separata con sole tre voci", () => {
    expect(employeeNavigation.map((item) => item.label)).toEqual([
      "Oggi",
      "Appuntamenti",
      "Profilo"
    ]);
    expect(employeeNavigation.map((item) => item.href)).toEqual([
      "/dipendente#oggi",
      "/dipendente#appuntamenti",
      "/dipendente#profilo"
    ]);
    expect(EMPLOYEE_TAB_CHANGE_EVENT).toBe("beautysouls-employee-tab-change");
    expect(parseEmployeeTab("#profilo")).toBe("profilo");
    expect(parseEmployeeTab("#appuntamenti")).toBe("appuntamenti");
    expect(parseEmployeeTab("#oggi")).toBe("oggi");
    expect(parseEmployeeTab("")).toBe("oggi");
  });

  it("capitalizza il nome e gestisce fallback", () => {
    expect(capitalizeDisplayName("laura")).toBe("Laura");
    expect(capitalizeDisplayName("  maria   rossi ")).toBe("Maria Rossi");
    expect(capitalizeDisplayName("")).toBe("Operatrice");
  });

  it("deduplica appuntamenti e rileva solo i nuovi dopo il primo carico", () => {
    const first = [{ id: "a" }, { id: "a" }, { id: "b" }];
    expect(dedupeAppointments(first)).toEqual([{ id: "a" }, { id: "b" }]);
    expect(findNewAppointmentIds([], first)).toEqual([]);
    expect(findNewAppointmentIds(first, [{ id: "b" }, { id: "c" }, { id: "c" }])).toEqual(["c"]);
  });
});
