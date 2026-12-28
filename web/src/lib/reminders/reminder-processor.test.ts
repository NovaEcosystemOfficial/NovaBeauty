import { describe, expect, it } from "vitest";
import { nextRetryAt, selectDueReminders, shouldRetry } from "./reminder-processor";

describe("reminder processor", () => {
  it("selects only due reminders for active appointments", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    const due = selectDueReminders(
      [
        {
          appointmentId: "due",
          ownerId: "owner-1",
          appointmentStart: new Date("2026-12-29T09:00:00.000Z"),
          reminderMinutes: 1440,
          status: "Confermato",
          clientName: "Giulia",
          serviceName: "Taglio"
        },
        {
          appointmentId: "cancelled",
          ownerId: "owner-1",
          appointmentStart: new Date("2026-12-29T09:00:00.000Z"),
          reminderMinutes: 1440,
          status: "Annullato",
          clientName: "Marco",
          serviceName: "Barba"
        },
        {
          appointmentId: "disabled",
          ownerId: "owner-1",
          appointmentStart: new Date("2026-12-29T09:00:00.000Z"),
          reminderMinutes: 0,
          status: "Prenotato",
          clientName: "Anna",
          serviceName: "Colore"
        }
      ],
      now
    );

    expect(due).toHaveLength(1);
    expect(due[0].appointmentId).toBe("due");
    expect(due[0].idempotencyKey).toContain("due:");
  });

  it("uses bounded retry backoff", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    expect(nextRetryAt(1, now)?.toISOString()).toBe("2026-12-28T10:05:00.000Z");
    expect(nextRetryAt(3, now)?.toISOString()).toBe("2026-12-28T11:00:00.000Z");
    expect(nextRetryAt(4, now)).toBeNull();
    expect(shouldRetry(2, new Date("2026-12-28T09:59:00.000Z"), now)).toBe(true);
    expect(shouldRetry(3, null, now)).toBe(false);
  });
});
