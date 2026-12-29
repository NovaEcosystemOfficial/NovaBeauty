export type SchedulableAppointment = {
  id: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: string;
};

const inactiveStatuses = new Set(["Annullato", "Non presentato"]);

export function timeToMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(minutes: number): string {
  const normalized = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

export function appointmentEndTime(time: string, durationMinutes: number): string | null {
  const start = timeToMinutes(time);
  if (start === null || !Number.isFinite(durationMinutes) || durationMinutes <= 0) return null;
  return minutesToTime(start + durationMinutes);
}

export function appointmentsOverlap(
  first: Pick<SchedulableAppointment, "date" | "time" | "durationMinutes">,
  second: Pick<SchedulableAppointment, "date" | "time" | "durationMinutes">
): boolean {
  if (first.date !== second.date) return false;
  const firstStart = timeToMinutes(first.time);
  const secondStart = timeToMinutes(second.time);
  if (firstStart === null || secondStart === null) return false;
  const firstEnd = firstStart + Math.max(0, first.durationMinutes);
  const secondEnd = secondStart + Math.max(0, second.durationMinutes);
  return firstStart < secondEnd && secondStart < firstEnd;
}

export function findAppointmentConflict<T extends SchedulableAppointment>(
  appointments: T[],
  candidate: Pick<SchedulableAppointment, "date" | "time" | "durationMinutes">,
  excludeAppointmentId?: string
): T | null {
  return (
    appointments.find(
      (appointment) =>
        appointment.id !== excludeAppointmentId &&
        !inactiveStatuses.has(appointment.status) &&
        appointmentsOverlap(appointment, candidate)
    ) ?? null
  );
}
