export const EMPLOYEE_POLL_INTERVAL_MS = 20_000;

export type EmployeeTab = "oggi" | "appuntamenti" | "profilo";

export const EMPLOYEE_TAB_CHANGE_EVENT = "beautysouls-employee-tab-change";

export const employeeNavigation = [
  { label: "Oggi", href: "/dipendente#oggi", tab: "oggi" },
  { label: "Appuntamenti", href: "/dipendente#appuntamenti", tab: "appuntamenti" },
  { label: "Profilo", href: "/dipendente#profilo", tab: "profilo" }
] as const;

export function parseEmployeeTab(hash: string | null | undefined): EmployeeTab {
  if (hash === "#appuntamenti" || hash === "appuntamenti") return "appuntamenti";
  if (hash === "#profilo" || hash === "profilo") return "profilo";
  return "oggi";
}

export function capitalizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name || "").trim().replace(/\s+/g, " ");
  if (!cleaned) return "Operatrice";
  return cleaned
    .split(" ")
    .map((part) => part.charAt(0).toLocaleUpperCase("it-IT") + part.slice(1))
    .join(" ");
}

export function dedupeAppointments<T extends { id: string }>(appointments: T[]): T[] {
  const seen = new Set<string>();
  return appointments.filter((appointment) => {
    if (seen.has(appointment.id)) return false;
    seen.add(appointment.id);
    return true;
  });
}

export function findNewAppointmentIds<T extends { id: string }>(
  previous: T[],
  next: T[]
): string[] {
  if (previous.length === 0) return [];
  const previousIds = new Set(previous.map((appointment) => appointment.id));
  return dedupeAppointments(next)
    .filter((appointment) => !previousIds.has(appointment.id))
    .map((appointment) => appointment.id);
}

export function shouldPollEmployeeAgenda(input: {
  visibilityState: DocumentVisibilityState | string;
  online: boolean;
}): boolean {
  return input.visibilityState === "visible" && input.online;
}
