"use client";

import type { User } from "firebase/auth";
import type { MembershipRecord, TeamRole } from "./team-membership";

export type PendingInvite = {
  ownerUid: string;
  operatorId: string;
  displayName: string;
  role: TeamRole;
  businessName: string;
};

export type TeamMeResponse = {
  memberships: MembershipRecord[];
  pendingInvites: PendingInvite[];
};

export type EmployeeAppointment = {
  id: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  serviceName: string;
  clientName: string;
  status: string;
  room: string | null;
  locationType: string | null;
  address: string | null;
  notes: string | null;
  startedAt: string | null;
  issueNote: string | null;
  issueDelayMinutes: number | null;
  allergies: string | null;
  contraindications: string | null;
  preferences: string | null;
  packageName: string | null;
  packageRemaining: number | null;
};

async function teamFetch<T>(user: User, path: string, init?: RequestInit): Promise<T> {
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {})
    }
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error || "Operazione non riuscita. Riprova tra poco.");
  }
  return payload;
}

export function fetchTeamMe(user: User) {
  return teamFetch<TeamMeResponse>(user, "/api/team/me");
}

export function acceptTeamInvite(user: User, ownerUid: string, operatorId: string) {
  return teamFetch<{ membership: MembershipRecord }>(user, "/api/team/invites/accept", {
    method: "POST",
    body: JSON.stringify({ ownerUid, operatorId })
  });
}

export function createTeamInvite(
  user: User,
  input: { operatorId?: string; email: string; displayName: string; role: TeamRole }
) {
  return teamFetch<{ operatorId: string; status: string }>(user, "/api/team/invites", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function updateTeamInvite(
  user: User,
  operatorId: string,
  action: "disable" | "enable" | "remove"
) {
  return teamFetch<{ ok: boolean }>(user, "/api/team/invites", {
    method: "PATCH",
    body: JSON.stringify({ operatorId, action })
  });
}

export function fetchEmployeeAgenda(user: User, ownerUid: string, operatorId: string) {
  const params = new URLSearchParams({ ownerUid, operatorId });
  return teamFetch<{ membership: MembershipRecord; appointments: EmployeeAppointment[] }>(
    user,
    `/api/team/agenda?${params.toString()}`
  );
}

export function employeeAction(
  user: User,
  input: {
    ownerUid: string;
    operatorId: string;
    appointmentId: string;
    action: "start" | "complete" | "report";
    note?: string;
    delayMinutes?: number;
  }
) {
  return teamFetch<{ ok: boolean; alreadyCompleted?: boolean; packageRemainingAfter?: number | null }>(
    user,
    "/api/team/appointments/action",
    { method: "POST", body: JSON.stringify(input) }
  );
}
