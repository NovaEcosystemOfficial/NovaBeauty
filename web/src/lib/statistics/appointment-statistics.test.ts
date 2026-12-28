import { describe, expect, it } from "vitest";
import {
  aggregateMonthlyStatistics,
  getMonthRange,
  type StatisticsAppointment
} from "./appointment-statistics";

function appointment(
  overrides: Partial<StatisticsAppointment> & Pick<StatisticsAppointment, "date">
): StatisticsAppointment {
  return {
    price: 50,
    status: "Completato",
    serviceName: "Taglio",
    clientId: "client-1",
    clientNameSnapshot: "Giulia Rossi",
    ...overrides
  };
}

describe("getMonthRange", () => {
  it("returns the first day of the month and the first day of the next month", () => {
    const { start, end } = getMonthRange(2026, 11);

    expect(start).toEqual(new Date(2026, 11, 1));
    expect(end).toEqual(new Date(2027, 0, 1));
  });
});

describe("aggregateMonthlyStatistics", () => {
  it("returns zeroed statistics for an empty month", () => {
    const statistics = aggregateMonthlyStatistics([], 2026, 11);

    expect(statistics.totalAppointments).toBe(0);
    expect(statistics.revenue).toBe(0);
    expect(statistics.averageTicket).toBe(0);
    expect(statistics.topServices).toEqual([]);
    expect(statistics.topClients).toEqual([]);
    expect(statistics.dailyRevenue).toHaveLength(31);
  });

  it("includes only appointments inside the selected month boundaries", () => {
    const statistics = aggregateMonthlyStatistics(
      [
        appointment({ date: new Date(2026, 10, 30, 23, 59), price: 10 }),
        appointment({ date: new Date(2026, 11, 1, 0, 0), price: 20 }),
        appointment({ date: new Date(2026, 11, 31, 23, 59), price: 30 }),
        appointment({ date: new Date(2027, 0, 1, 0, 0), price: 40 })
      ],
      2026,
      11
    );

    expect(statistics.totalAppointments).toBe(2);
    expect(statistics.revenue).toBe(50);
  });

  it("counts revenue and average ticket only from completed appointments", () => {
    const statistics = aggregateMonthlyStatistics(
      [
        appointment({ date: new Date(2026, 11, 2, 10), price: 45.5 }),
        appointment({ date: new Date(2026, 11, 3, 10), price: 64.5 }),
        appointment({ date: new Date(2026, 11, 4, 10), price: 100, status: "Annullato" }),
        appointment({ date: new Date(2026, 11, 5, 10), price: 80, status: "Confermato" })
      ],
      2026,
      11
    );

    expect(statistics.totalAppointments).toBe(4);
    expect(statistics.completedAppointments).toBe(2);
    expect(statistics.cancelledAppointments).toBe(1);
    expect(statistics.scheduledAppointments).toBe(1);
    expect(statistics.revenue).toBe(110);
    expect(statistics.averageTicket).toBe(55);
    expect(statistics.completionRate).toBe(0.5);
    expect(statistics.cancellationRate).toBe(0.25);
  });

  it("ranks services and clients by completed revenue", () => {
    const statistics = aggregateMonthlyStatistics(
      [
        appointment({
          date: new Date(2026, 11, 2, 10),
          price: 40,
          serviceName: "Taglio",
          clientId: "client-1",
          clientNameSnapshot: "Giulia Rossi"
        }),
        appointment({
          date: new Date(2026, 11, 9, 10),
          price: 70,
          serviceName: "Colore",
          clientId: "client-2",
          clientNameSnapshot: "Marco Bianchi"
        }),
        appointment({
          date: new Date(2026, 11, 16, 10),
          price: 40,
          serviceName: "Taglio",
          clientId: "client-1",
          clientNameSnapshot: "Giulia Rossi"
        }),
        appointment({
          date: new Date(2026, 11, 20, 10),
          price: 90,
          serviceName: "Colore",
          status: "Annullato",
          clientId: "client-2",
          clientNameSnapshot: "Marco Bianchi"
        })
      ],
      2026,
      11
    );

    expect(statistics.topServices[0]).toEqual({
      serviceName: "Taglio",
      appointments: 2,
      completedAppointments: 2,
      revenue: 80
    });
    expect(statistics.topClients[0]).toEqual({
      clientId: "client-1",
      clientName: "Giulia Rossi",
      completedAppointments: 2,
      revenue: 80
    });
  });

  it("builds a daily revenue series for completed appointments", () => {
    const statistics = aggregateMonthlyStatistics(
      [
        appointment({ date: new Date(2026, 11, 2, 9), price: 35 }),
        appointment({ date: new Date(2026, 11, 2, 15), price: 45 }),
        appointment({ date: new Date(2026, 11, 24, 11), price: 60, status: "Prenotato" })
      ],
      2026,
      11
    );

    expect(statistics.dailyRevenue[1]).toEqual({
      day: 2,
      revenue: 80,
      completedAppointments: 2
    });
    expect(statistics.dailyRevenue[23]).toEqual({
      day: 24,
      revenue: 0,
      completedAppointments: 0
    });
  });

  it("accepts Firestore-like timestamp objects", () => {
    const statistics = aggregateMonthlyStatistics(
      [
        appointment({
          date: { toDate: () => new Date(2026, 11, 12, 12) },
          price: 55
        })
      ],
      2026,
      11
    );

    expect(statistics.revenue).toBe(55);
    expect(statistics.dailyRevenue[11].completedAppointments).toBe(1);
  });
});
