import { describe, expect, it } from "vitest";
import {
  computeReminderAt,
  generateAvailableSlots,
  hasOperatorPermission,
  isSubscriptionUsable,
  reminderIdempotencyKey,
  trialEndDate
} from "./commercial-foundations";

describe("commercial foundations", () => {
  it("generates booking slots excluding busy intervals", () => {
    expect(
      generateAvailableSlots({
        openingMinutes: 9 * 60,
        closingMinutes: 11 * 60,
        durationMinutes: 60,
        stepMinutes: 30,
        busySlots: [{ startMinutes: 10 * 60, endMinutes: 11 * 60 }]
      })
    ).toEqual([9 * 60]);
  });

  it("computes reminder time and a stable idempotency key", () => {
    const start = new Date("2026-12-29T10:00:00.000Z");
    expect(computeReminderAt(start, 1440)?.toISOString()).toBe("2026-12-28T10:00:00.000Z");
    expect(computeReminderAt(start, 0)).toBeNull();
    expect(reminderIdempotencyKey("apt-1", start, 1440)).toBe(
      "apt-1:2026-12-29T10:00:00.000Z:1440"
    );
  });

  it("applies the operator permission matrix", () => {
    expect(hasOperatorPermission("owner", "manage_billing")).toBe(true);
    expect(hasOperatorPermission("admin", "manage_billing")).toBe(false);
    expect(hasOperatorPermission("operator", "manage_appointments")).toBe(true);
    expect(hasOperatorPermission("viewer", "manage_clients")).toBe(false);
  });

  it("evaluates trial and subscription usability", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    expect(trialEndDate(now).toISOString()).toBe("2027-01-11T12:00:00.000Z");
    expect(isSubscriptionUsable("trialing", trialEndDate(now), now)).toBe(true);
    expect(isSubscriptionUsable("active", new Date("2026-12-27T12:00:00.000Z"), now)).toBe(false);
    expect(isSubscriptionUsable("past_due", trialEndDate(now), now)).toBe(false);
  });
});
