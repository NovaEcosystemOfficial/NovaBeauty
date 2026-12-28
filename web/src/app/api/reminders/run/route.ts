import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { nextRetryAt, selectDueReminders, shouldRetry } from "@/lib/reminders/reminder-processor";
import {
  getAdminFirestore,
  getAdminMessaging,
  ServerConfigurationError
} from "@/lib/server/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
      return NextResponse.json(
        { error: "Promemoria automatici non configurati: manca CRON_SECRET." },
        { status: 503 }
      );
    }
    if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Non autorizzato." }, { status: 401 });
    }

    const db = getAdminFirestore();
    const now = new Date();
    const horizon = new Date(now.getTime() + 3 * 24 * 60 * 60_000);
    const snapshot = await db
      .collectionGroup("appointments")
      .where("date", ">", Timestamp.fromDate(now))
      .where("date", "<=", Timestamp.fromDate(horizon))
      .get();

    const candidates = snapshot.docs.map((document) => {
      const appointment = document.data();
      return {
        appointmentId: document.id,
        ownerId: String(appointment.ownerId),
        appointmentStart: (appointment.date as Timestamp).toDate(),
        reminderMinutes: Number(appointment.reminderMinutes || 0),
        status: String(appointment.status),
        clientName: String(appointment.clientNameSnapshot || "Cliente"),
        serviceName: String(appointment.serviceName || "Appuntamento")
      };
    });
    const dueReminders = selectDueReminders(candidates, now);

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const reminder of dueReminders) {
      const deliveryId = Buffer.from(reminder.idempotencyKey).toString("base64url");
      const deliveryRef = db.doc(
        `novabeautyUsers/${reminder.ownerId}/reminderDeliveries/${deliveryId}`
      );
      const claim = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(deliveryRef);
        if (existing.exists) {
          const delivery = existing.data();
          if (delivery?.status === "sent" || delivery?.status === "processing") {
            return { shouldSend: false, attempts: Number(delivery?.attempts || 0) };
          }
          const attempts = Number(delivery?.attempts || 0);
          const retryAt = delivery?.nextRetryAt?.toDate?.() ?? null;
          if (!shouldRetry(attempts, retryAt, now)) {
            return { shouldSend: false, attempts };
          }
          transaction.update(deliveryRef, {
            status: "processing",
            attempts: attempts + 1,
            updatedAt: FieldValue.serverTimestamp()
          });
          return { shouldSend: true, attempts: attempts + 1 };
        }

        transaction.set(deliveryRef, {
          appointmentId: reminder.appointmentId,
          idempotencyKey: reminder.idempotencyKey,
          status: "processing",
          attempts: 1,
          reminderAt: Timestamp.fromDate(reminder.reminderAt),
          appointmentStart: Timestamp.fromDate(reminder.appointmentStart),
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
        return { shouldSend: true, attempts: 1 };
      });

      if (!claim.shouldSend) {
        skipped += 1;
        continue;
      }

      try {
        const tokensSnapshot = await db
          .collection(`novabeautyUsers/${reminder.ownerId}/messagingTokens`)
          .get();
        const tokens = tokensSnapshot.docs
          .map((document) => String(document.data().token || document.id))
          .filter(Boolean);

        if (tokens.length === 0) {
          throw new Error("NO_DEVICE_TOKEN");
        }

        const response = await getAdminMessaging().sendEachForMulticast({
          tokens,
          notification: {
            title: "Promemoria appuntamento",
            body: `${reminder.clientName} · ${reminder.serviceName} · ${reminder.appointmentStart.toLocaleString("it-IT", { timeZone: "Europe/Rome" })}`
          },
          data: {
            appointmentId: reminder.appointmentId,
            type: "appointment_reminder"
          }
        });

        if (response.successCount === 0) {
          throw new Error("FCM_SEND_FAILED");
        }

        await deliveryRef.update({
          status: "sent",
          sentAt: FieldValue.serverTimestamp(),
          successCount: response.successCount,
          failureCount: response.failureCount,
          updatedAt: FieldValue.serverTimestamp()
        });
        sent += 1;
      } catch (sendError) {
        failed += 1;
        const retryAt = nextRetryAt(claim.attempts, now);
        await deliveryRef.update({
          status: retryAt ? "failed" : "dead",
          lastError: sendError instanceof Error ? sendError.message : "SEND_FAILED",
          nextRetryAt: retryAt ? Timestamp.fromDate(retryAt) : null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }

    return NextResponse.json({ checked: candidates.length, due: dueReminders.length, sent, skipped, failed });
  } catch (error) {
    if (error instanceof ServerConfigurationError) {
      return NextResponse.json(
        { error: "Promemoria automatici non configurati: mancano credenziali Firebase Admin." },
        { status: 503 }
      );
    }
    console.error("Reminder run failed", error);
    return NextResponse.json({ error: "Esecuzione promemoria non riuscita." }, { status: 500 });
  }
}
