import { computeReminderAt, reminderIdempotencyKey } from "@/lib/commercial/commercial-foundations";

export type ReminderCandidate = {
  appointmentId: string;
  ownerId: string;
  appointmentStart: Date;
  reminderMinutes: number;
  status: string;
  clientName: string;
  serviceName: string;
};

export type DueReminder = ReminderCandidate & {
  reminderAt: Date;
  idempotencyKey: string;
};

export function selectDueReminders(
  candidates: ReminderCandidate[],
  now = new Date()
): DueReminder[] {
  return candidates.flatMap((candidate) => {
    if (candidate.status !== "Prenotato" && candidate.status !== "Confermato") {
      return [];
    }
    const reminderAt = computeReminderAt(candidate.appointmentStart, candidate.reminderMinutes);
    if (!reminderAt || reminderAt.getTime() > now.getTime() || candidate.appointmentStart.getTime() <= now.getTime()) {
      return [];
    }

    return [
      {
        ...candidate,
        reminderAt,
        idempotencyKey: reminderIdempotencyKey(
          candidate.appointmentId,
          candidate.appointmentStart,
          candidate.reminderMinutes
        )
      }
    ];
  });
}

export function nextRetryAt(attempt: number, now = new Date()): Date | null {
  const delaysMinutes = [5, 15, 60];
  const delay = delaysMinutes[attempt - 1];
  if (!delay) {
    return null;
  }
  return new Date(now.getTime() + delay * 60_000);
}

export function shouldRetry(attempts: number, nextRetry: Date | null, now = new Date()): boolean {
  return attempts < 3 && (!nextRetry || nextRetry.getTime() <= now.getTime());
}
