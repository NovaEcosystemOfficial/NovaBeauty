import { describe, expect, it } from "vitest";
import {
  canAcceptInvite,
  canEmployeeAct,
  filterEmployeeAppointments,
  isMembershipActive,
  isValidEmail,
  normalizeEmail,
  splitEmployeeAgenda,
  toOwnerInviteSummaries
} from "./team-membership";

describe("team membership", () => {
  it("normalizza e valida email", () => {
    expect(normalizeEmail("  Sara@Example.IT ")).toBe("sara@example.it");
    expect(isValidEmail("sara@example.it")).toBe(true);
    expect(isValidEmail("non-email")).toBe(false);
  });

  it("accetta invito solo con email corrispondente e non disattivato", () => {
    const invite = { email: "dip@example.it", status: "invited" as const, memberUid: null };
    expect(canAcceptInvite(invite, "DIP@example.it", "uid1")).toBe(true);
    expect(canAcceptInvite(invite, "altra@example.it", "uid1")).toBe(false);
    expect(canAcceptInvite({ ...invite, status: "disabled" }, "dip@example.it", "uid1")).toBe(false);
    expect(canAcceptInvite({ ...invite, memberUid: "uid2" }, "dip@example.it", "uid1")).toBe(false);
    expect(canAcceptInvite({ ...invite, memberUid: "uid1" }, "dip@example.it", "uid1")).toBe(true);
  });

  it("membership attiva solo se operatore attivo e collegato", () => {
    expect(isMembershipActive({ status: "active", memberUid: "uid1" }, "uid1")).toBe(true);
    expect(isMembershipActive({ status: "disabled", memberUid: "uid1" }, "uid1")).toBe(false);
    expect(isMembershipActive({ status: "invited", memberUid: null }, "uid1")).toBe(false);
    expect(isMembershipActive(null, "uid1")).toBe(false);
  });

  it("sola lettura non può agire sugli appuntamenti", () => {
    expect(canEmployeeAct("operator")).toBe(true);
    expect(canEmployeeAct("admin")).toBe(true);
    expect(canEmployeeAct("viewer")).toBe(false);
  });

  it("filtra solo gli appuntamenti assegnati e separa oggi/prossimi", () => {
    const appointments = [
      { id: "a", operatorId: "op1", dateKey: "2026-12-31", startTime: "16:00" },
      { id: "b", operatorId: "op2", dateKey: "2026-12-31", startTime: "09:00" },
      { id: "c", operatorId: "op1", dateKey: "2026-12-31", startTime: "09:30" },
      { id: "d", operatorId: "op1", dateKey: "2027-01-02", startTime: "10:00" },
      { id: "e", operatorId: null, dateKey: "2026-12-31", startTime: "08:00" }
    ];
    const mine = filterEmployeeAppointments(appointments, "op1");
    expect(mine.map((item) => item.id)).toEqual(["c", "a", "d"]);
    const split = splitEmployeeAgenda(mine, "2026-12-31");
    expect(split.today.map((item) => item.id)).toEqual(["c", "a"]);
    expect(split.upcoming.map((item) => item.id)).toEqual(["d"]);
  });

  it("lista inviti titolare: ordinata per nome, senza memberUid, default sicuri", () => {
    const invites = toOwnerInviteSummaries([
      { id: "op2", data: { displayName: "Sara", email: " Sara@Example.IT ", role: "viewer", status: "active", memberUid: "uid-sara" } },
      { id: "op1", data: { displayName: "anna", email: "anna@example.it", role: "operator", status: "invited", memberUid: null } },
      { id: "op3", data: { displayName: "Bea", email: "", role: "strano", active: false } }
    ]);
    expect(invites).toEqual([
      { operatorId: "op1", displayName: "anna", email: "anna@example.it", role: "operator", status: "invited" },
      { operatorId: "op3", displayName: "Bea", email: "", role: "operator", status: "disabled" },
      { operatorId: "op2", displayName: "Sara", email: "sara@example.it", role: "viewer", status: "active" }
    ]);
    expect(JSON.stringify(invites)).not.toContain("memberUid");
    expect(JSON.stringify(invites)).not.toContain("uid-sara");
  });
});
