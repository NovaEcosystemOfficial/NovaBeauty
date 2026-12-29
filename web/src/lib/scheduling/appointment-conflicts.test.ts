import { describe, expect, it } from "vitest";
import { appointmentEndTime, findAppointmentConflict } from "./appointment-conflicts";

describe("conflitti appuntamenti", () => {
  const appointments = [
    { id: "a", date: "2026-12-29", time: "10:00", durationMinutes: 60, status: "Confermato" },
    { id: "b", date: "2026-12-29", time: "12:00", durationMinutes: 45, status: "Annullato" }
  ];

  it("rileva sovrapposizioni usando la durata", () => {
    expect(
      findAppointmentConflict(appointments, { date: "2026-12-29", time: "10:45", durationMinutes: 30 })?.id
    ).toBe("a");
  });

  it("consente appuntamenti consecutivi e ignora annullati", () => {
    expect(
      findAppointmentConflict(appointments, { date: "2026-12-29", time: "11:00", durationMinutes: 60 })
    ).toBeNull();
  });

  it("esclude se stesso durante lo spostamento", () => {
    expect(
      findAppointmentConflict(
        appointments,
        { date: "2026-12-29", time: "10:30", durationMinutes: 60 },
        "a"
      )
    ).toBeNull();
  });

  it("calcola l'orario di fine", () => {
    expect(appointmentEndTime("09:30", 75)).toBe("10:45");
    expect(appointmentEndTime("25:00", 30)).toBeNull();
  });
});
