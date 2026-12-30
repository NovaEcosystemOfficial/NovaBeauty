import { describe, expect, it } from "vitest";
import {
  isPackageEligibleForClient,
  packageRemainingSessions,
  packageResidualValue,
  packageStatus,
  planPackageSessionDeduction,
  summarizeTreatmentPackages
} from "./treatment-packages";

const now = new Date("2026-12-30T12:00:00");

describe("treatment packages", () => {
  it("derives remaining sessions from used sessions and clamps values", () => {
    expect(packageRemainingSessions({ clientId: "c1", totalSessions: 10, usedSessions: 3 })).toBe(7);
    expect(packageRemainingSessions({ clientId: "c1", totalSessions: 5, usedSessions: 9 })).toBe(0);
    expect(packageRemainingSessions({ clientId: "c1", totalSessions: 5, remainingSessions: 99 })).toBe(5);
  });

  it("classifies active, expiring, expired and exhausted packages", () => {
    expect(packageStatus({ clientId: "c1", totalSessions: 5, usedSessions: 1, expiresAt: "2027-03-01" }, now)).toBe("active");
    expect(packageStatus({ clientId: "c1", totalSessions: 5, usedSessions: 1, expiresAt: "2027-01-10" }, now)).toBe("expiring");
    expect(packageStatus({ clientId: "c1", totalSessions: 5, usedSessions: 1, expiresAt: "2026-12-29" }, now)).toBe("expired");
    expect(packageStatus({ clientId: "c1", totalSessions: 5, usedSessions: 5 }, now)).toBe("exhausted");
  });

  it("only allows eligible packages for the same client", () => {
    const item = { clientId: "c1", totalSessions: 5, usedSessions: 1, expiresAt: "2027-02-01" };
    expect(isPackageEligibleForClient(item, "c1", now)).toBe(true);
    expect(isPackageEligibleForClient(item, "c2", now)).toBe(false);
    expect(isPackageEligibleForClient({ ...item, usedSessions: 5 }, "c1", now)).toBe(false);
  });

  it("plans one deduction and blocks mismatch, exhausted and expired", () => {
    expect(planPackageSessionDeduction({ clientId: "c1", totalSessions: 10, usedSessions: 3 }, "c1", now)).toEqual({
      totalSessions: 10,
      usedSessions: 4,
      remainingBefore: 7,
      remainingAfter: 6
    });
    expect(() => planPackageSessionDeduction({ clientId: "c1", totalSessions: 5, usedSessions: 1 }, "c2", now)).toThrow(/altra cliente/);
    expect(() => planPackageSessionDeduction({ clientId: "c1", totalSessions: 5, usedSessions: 5 }, "c1", now)).toThrow(/esaurito/);
    expect(() => planPackageSessionDeduction({ clientId: "c1", totalSessions: 5, usedSessions: 1, expiresAt: "2026-12-01" }, "c1", now)).toThrow(/scaduto/);
  });

  it("summarizes remaining sessions, residual value and attention items", () => {
    const summary = summarizeTreatmentPackages([
      { clientId: "c1", totalSessions: 10, usedSessions: 3, price: 300, expiresAt: "2027-03-01" },
      { clientId: "c2", totalSessions: 5, usedSessions: 4, price: 100, expiresAt: "2027-01-05" }
    ], now);
    expect(summary.remainingSessions).toBe(8);
    expect(summary.residualValue).toBe(230);
    expect(summary.attention).toHaveLength(1);
    expect(packageResidualValue({ clientId: "c1", totalSessions: 3, usedSessions: 1, price: 100 })).toBe(66.67);
  });
});
