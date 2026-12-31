/**
 * Logica pura membership dipendenti Beauty&Souls.
 *
 * Modello: la titolare invita per email (documento in
 * novabeautyUsers/{ownerUid}/operators/{operatorId}); la dipendente si
 * registra con la stessa email e accetta tramite API server, che verifica
 * ID token + email e collega memberUid. L'accesso ai dati del centro passa
 * solo dalle API server (Admin SDK): il client della dipendente non legge
 * mai direttamente il namespace della titolare.
 */

export type TeamRole = "admin" | "operator" | "viewer";
export type OperatorStatus = "invited" | "active" | "disabled";

export type OperatorRecord = {
  ownerId: string;
  email: string;
  displayName: string;
  role: TeamRole;
  status: OperatorStatus;
  memberUid?: string | null;
};

export type MembershipRecord = {
  ownerUid: string;
  operatorId: string;
  memberUid: string;
  email: string;
  displayName: string;
  role: TeamRole;
  status: OperatorStatus;
  businessName?: string | null;
};

export const teamRoleLabels: Record<TeamRole, string> = {
  admin: "Amministratrice",
  operator: "Operatrice",
  viewer: "Sola lettura"
};

export const operatorStatusLabels: Record<OperatorStatus, string> = {
  invited: "Invitata",
  active: "Attiva",
  disabled: "Disattivata"
};

export function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

export function isTeamRole(value: unknown): value is TeamRole {
  return value === "admin" || value === "operator" || value === "viewer";
}

/** Un invito è accettabile solo se email combacia e non è disattivato. */
export function canAcceptInvite(
  operator: Pick<OperatorRecord, "email" | "status" | "memberUid">,
  accountEmail: string | null | undefined,
  accountUid: string
): boolean {
  if (operator.status === "disabled") return false;
  if (normalizeEmail(operator.email) !== normalizeEmail(accountEmail)) return false;
  if (operator.memberUid && operator.memberUid !== accountUid) return false;
  return true;
}

/** Membership attiva: operatore attivo e collegato a questo account. */
export function isMembershipActive(
  operator: Pick<OperatorRecord, "status" | "memberUid"> | null | undefined,
  accountUid: string
): boolean {
  return Boolean(operator && operator.status === "active" && operator.memberUid === accountUid);
}

/** Sola lettura vede l'agenda ma non inizia/completa/segnala. */
export function canEmployeeAct(role: TeamRole): boolean {
  return role === "operator" || role === "admin";
}

export type EmployeeAppointmentLike = {
  operatorId?: string | null;
  status?: string | null;
  dateKey: string;
};

/** Solo appuntamenti assegnati a questa operatrice, ordinati per data/ora. */
export function filterEmployeeAppointments<T extends EmployeeAppointmentLike & { startTime?: string }>(
  appointments: T[],
  operatorId: string
): T[] {
  return appointments
    .filter((appointment) => appointment.operatorId === operatorId)
    .sort((a, b) =>
      `${a.dateKey} ${a.startTime ?? ""}`.localeCompare(`${b.dateKey} ${b.startTime ?? ""}`)
    );
}

export function splitEmployeeAgenda<T extends EmployeeAppointmentLike>(
  appointments: T[],
  todayKey: string
): { today: T[]; upcoming: T[] } {
  return {
    today: appointments.filter((appointment) => appointment.dateKey === todayKey),
    upcoming: appointments.filter((appointment) => appointment.dateKey > todayKey)
  };
}

export type OwnerInviteSummary = {
  operatorId: string;
  displayName: string;
  email: string;
  role: TeamRole;
  status: OperatorStatus;
};

/**
 * Vista titolare (desktop/PWA) degli operatori del proprio namespace:
 * solo campi pubblici dell'invito, mai memberUid o dati interni.
 * Ordinata per nome, poi email, poi id per stabilità.
 */
export function toOwnerInviteSummaries(
  docs: Array<{ id: string; data: Record<string, unknown> }>
): OwnerInviteSummary[] {
  const invites = docs.map(({ id, data }) => {
    const status: OperatorStatus =
      data.status === "active" || data.status === "disabled" || data.status === "invited"
        ? data.status
        : data.active === false
          ? "disabled"
          : data.memberUid
            ? "active"
            : "invited";
    return {
      operatorId: id,
      displayName: typeof data.displayName === "string" ? data.displayName.trim() : "",
      email: normalizeEmail(typeof data.email === "string" ? data.email : ""),
      role: isTeamRole(data.role) ? data.role : ("operator" as TeamRole),
      status
    };
  });
  invites.sort(
    (a, b) =>
      a.displayName.localeCompare(b.displayName, "it", { sensitivity: "base" }) ||
      a.email.localeCompare(b.email) ||
      a.operatorId.localeCompare(b.operatorId)
  );
  return invites;
}
