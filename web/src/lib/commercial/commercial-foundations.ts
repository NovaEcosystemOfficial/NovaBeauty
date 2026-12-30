/**
 * Fondazioni commerciali Beauty&Souls.
 *
 * Queste funzioni preparano booking pubblico, promemoria, operatori e
 * abbonamenti senza attivare flussi che richiedono nuove regole Firebase,
 * backend schedulato o provider di pagamento. Non sostituiscono quelle parti.
 */

export type BusySlot = { startMinutes: number; endMinutes: number };

export function generateAvailableSlots(options: {
  openingMinutes: number;
  closingMinutes: number;
  durationMinutes: number;
  stepMinutes?: number;
  busySlots?: BusySlot[];
}): number[] {
  const step = options.stepMinutes ?? 15;
  if (options.durationMinutes <= 0 || step <= 0 || options.closingMinutes <= options.openingMinutes) {
    return [];
  }

  const slots: number[] = [];
  for (
    let start = options.openingMinutes;
    start + options.durationMinutes <= options.closingMinutes;
    start += step
  ) {
    const end = start + options.durationMinutes;
    const conflicts = (options.busySlots ?? []).some(
      (busy) => start < busy.endMinutes && end > busy.startMinutes
    );
    if (!conflicts) {
      slots.push(start);
    }
  }
  return slots;
}

export function computeReminderAt(appointmentStart: Date, reminderMinutes: number): Date | null {
  if (!Number.isFinite(reminderMinutes) || reminderMinutes <= 0) {
    return null;
  }
  return new Date(appointmentStart.getTime() - reminderMinutes * 60_000);
}

export function reminderIdempotencyKey(
  appointmentId: string,
  appointmentStart: Date,
  reminderMinutes: number
): string {
  return `${appointmentId}:${appointmentStart.toISOString()}:${reminderMinutes}`;
}

export type OperatorRole = "owner" | "admin" | "operator" | "viewer";
export type OperatorPermission =
  | "manage_billing"
  | "manage_operators"
  | "manage_settings"
  | "manage_clients"
  | "manage_appointments"
  | "manage_inventory"
  | "view_statistics";

const rolePermissions: Record<OperatorRole, OperatorPermission[]> = {
  owner: [
    "manage_billing",
    "manage_operators",
    "manage_settings",
    "manage_clients",
    "manage_appointments",
    "manage_inventory",
    "view_statistics"
  ],
  admin: [
    "manage_operators",
    "manage_settings",
    "manage_clients",
    "manage_appointments",
    "manage_inventory",
    "view_statistics"
  ],
  operator: ["manage_clients", "manage_appointments", "manage_inventory"],
  viewer: ["view_statistics"]
};

export function hasOperatorPermission(role: OperatorRole, permission: OperatorPermission): boolean {
  return rolePermissions[role].includes(permission);
}

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "cancelled" | "expired";

export function isSubscriptionUsable(
  status: SubscriptionStatus,
  currentPeriodEnd: Date,
  now = new Date()
): boolean {
  if (status === "trialing" || status === "active") {
    return currentPeriodEnd.getTime() > now.getTime();
  }
  return false;
}

export function trialEndDate(start = new Date(), trialDays = 14): Date {
  return new Date(start.getTime() + trialDays * 24 * 60 * 60_000);
}
