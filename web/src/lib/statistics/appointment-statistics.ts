export type AppointmentStatus = "Prenotato" | "Confermato" | "Completato" | "Annullato";

export type StatisticsAppointment = {
  date: Date | { toDate: () => Date };
  price: number;
  status: AppointmentStatus;
  serviceName: string;
  clientId: string;
  clientNameSnapshot: string;
};

export type ServiceStatistics = {
  serviceName: string;
  appointments: number;
  completedAppointments: number;
  revenue: number;
};

export type ClientStatistics = {
  clientId: string;
  clientName: string;
  completedAppointments: number;
  revenue: number;
};

export type DailyRevenue = {
  day: number;
  revenue: number;
  completedAppointments: number;
};

export type MonthlyStatistics = {
  year: number;
  monthIndex: number;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  scheduledAppointments: number;
  revenue: number;
  averageTicket: number;
  completionRate: number;
  cancellationRate: number;
  topServices: ServiceStatistics[];
  topClients: ClientStatistics[];
  dailyRevenue: DailyRevenue[];
};

function appointmentDate(appointment: StatisticsAppointment): Date {
  return appointment.date instanceof Date ? appointment.date : appointment.date.toDate();
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getMonthRange(year: number, monthIndex: number): { start: Date; end: Date } {
  return {
    start: new Date(year, monthIndex, 1),
    end: new Date(year, monthIndex + 1, 1)
  };
}

export function aggregateMonthlyStatistics(
  appointments: StatisticsAppointment[],
  year: number,
  monthIndex: number
): MonthlyStatistics {
  const { start, end } = getMonthRange(year, monthIndex);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const monthlyAppointments = appointments.filter((appointment) => {
    const date = appointmentDate(appointment);
    return date >= start && date < end;
  });

  const completed = monthlyAppointments.filter((appointment) => appointment.status === "Completato");
  const cancelled = monthlyAppointments.filter((appointment) => appointment.status === "Annullato");
  const scheduled = monthlyAppointments.filter(
    (appointment) => appointment.status === "Prenotato" || appointment.status === "Confermato"
  );

  const revenue = roundMoney(completed.reduce((total, appointment) => total + (appointment.price || 0), 0));
  const totalAppointments = monthlyAppointments.length;

  const services = new Map<string, ServiceStatistics>();
  for (const appointment of monthlyAppointments) {
    if (appointment.status === "Annullato") {
      continue;
    }

    const serviceName = appointment.serviceName.trim() || "Servizio senza nome";
    const current = services.get(serviceName) ?? {
      serviceName,
      appointments: 0,
      completedAppointments: 0,
      revenue: 0
    };

    current.appointments += 1;
    if (appointment.status === "Completato") {
      current.completedAppointments += 1;
      current.revenue = roundMoney(current.revenue + (appointment.price || 0));
    }
    services.set(serviceName, current);
  }

  const clients = new Map<string, ClientStatistics>();
  for (const appointment of completed) {
    const current = clients.get(appointment.clientId) ?? {
      clientId: appointment.clientId,
      clientName: appointment.clientNameSnapshot.trim() || "Cliente senza nome",
      completedAppointments: 0,
      revenue: 0
    };

    current.completedAppointments += 1;
    current.revenue = roundMoney(current.revenue + (appointment.price || 0));
    clients.set(appointment.clientId, current);
  }

  const dailyRevenue: DailyRevenue[] = Array.from({ length: daysInMonth }, (_, index) => ({
    day: index + 1,
    revenue: 0,
    completedAppointments: 0
  }));

  for (const appointment of completed) {
    const dayIndex = appointmentDate(appointment).getDate() - 1;
    dailyRevenue[dayIndex].revenue = roundMoney(dailyRevenue[dayIndex].revenue + (appointment.price || 0));
    dailyRevenue[dayIndex].completedAppointments += 1;
  }

  return {
    year,
    monthIndex,
    totalAppointments,
    completedAppointments: completed.length,
    cancelledAppointments: cancelled.length,
    scheduledAppointments: scheduled.length,
    revenue,
    averageTicket: completed.length > 0 ? roundMoney(revenue / completed.length) : 0,
    completionRate: totalAppointments > 0 ? completed.length / totalAppointments : 0,
    cancellationRate: totalAppointments > 0 ? cancelled.length / totalAppointments : 0,
    topServices: [...services.values()]
      .sort((a, b) => b.revenue - a.revenue || b.appointments - a.appointments || a.serviceName.localeCompare(b.serviceName, "it"))
      .slice(0, 5),
    topClients: [...clients.values()]
      .sort((a, b) => b.revenue - a.revenue || b.completedAppointments - a.completedAppointments || a.clientName.localeCompare(b.clientName, "it"))
      .slice(0, 5),
    dailyRevenue
  };
}
