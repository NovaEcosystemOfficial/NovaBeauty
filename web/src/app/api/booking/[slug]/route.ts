import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import {
  bookingStartDate,
  isRateLimited,
  isValidSalonSlug,
  minutesToTime,
  normalizeItalianPhone,
  slotSegmentIds,
  validateBookingRequest,
  type BookingRequestInput,
  type PublicBookingService
} from "@/lib/booking/booking";
import { generateAvailableSlots, type BusySlot } from "@/lib/commercial/commercial-foundations";
import { getAdminFirestore, ServerConfigurationError } from "@/lib/server/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PublicSalon = {
  ownerId: string;
  businessName: string;
  description?: string;
  phone?: string;
  enabled: boolean;
  openingMinutes: number;
  closingMinutes: number;
  services: PublicBookingService[];
};

const requestLog = new Map<string, number[]>();

function configurationResponse(error: unknown) {
  if (error instanceof ServerConfigurationError) {
    return NextResponse.json(
      { error: "Prenotazioni online non ancora configurate per questo centro." },
      { status: 503 }
    );
  }
  console.error("Booking API failed", error);
  return NextResponse.json({ error: "Servizio prenotazioni non disponibile." }, { status: 500 });
}

async function loadSalon(slug: string): Promise<PublicSalon | null> {
  const snapshot = await getAdminFirestore().doc(`publicSalons/${slug}`).get();
  if (!snapshot.exists) {
    return null;
  }
  const salon = snapshot.data() as PublicSalon;
  return salon.enabled ? salon : null;
}

async function busySlots(ownerId: string, date: string): Promise<BusySlot[]> {
  const start = bookingStartDate(date, 0);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);
  const snapshot = await getAdminFirestore()
    .collection(`novabeautyUsers/${ownerId}/appointments`)
    .where("date", ">=", Timestamp.fromDate(start))
    .where("date", "<", Timestamp.fromDate(end))
    .get();

  return snapshot.docs.flatMap((document) => {
    const appointment = document.data();
    if (appointment.status === "Annullato") {
      return [];
    }
    const [hours, minutes] = String(appointment.startTime).split(":").map(Number);
    const startMinutes = hours * 60 + minutes;
    return [{ startMinutes, endMinutes: startMinutes + Number(appointment.durationMinutes || 0) }];
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!isValidSalonSlug(slug)) {
      return NextResponse.json({ error: "Centro non trovato." }, { status: 404 });
    }

    const salon = await loadSalon(slug);
    if (!salon) {
      return NextResponse.json({ error: "Centro non trovato o prenotazioni disattivate." }, { status: 404 });
    }

    const url = new URL(request.url);
    const date = url.searchParams.get("date");
    const serviceId = url.searchParams.get("serviceId");
    let slots: number[] = [];

    if (date && serviceId) {
      const service = salon.services.find((item) => item.id === serviceId);
      if (service) {
        const now = new Date();
        slots = generateAvailableSlots({
          openingMinutes: salon.openingMinutes,
          closingMinutes: salon.closingMinutes,
          durationMinutes: service.durationMinutes,
          stepMinutes: 15,
          busySlots: await busySlots(salon.ownerId, date)
        }).filter((slot) => bookingStartDate(date, slot).getTime() > now.getTime());
      }
    }

    return NextResponse.json({
      businessName: salon.businessName,
      description: salon.description ?? "",
      phone: salon.phone ?? "",
      services: salon.services,
      slots
    });
  } catch (error) {
    return configurationResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    if (!isValidSalonSlug(slug)) {
      return NextResponse.json({ error: "Centro non trovato." }, { status: 404 });
    }

    const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const now = Date.now();
    const timestamps = requestLog.get(forwardedFor) ?? [];
    if (isRateLimited(timestamps, now)) {
      return NextResponse.json(
        { error: "Troppe richieste. Riprova tra qualche minuto." },
        { status: 429 }
      );
    }
    requestLog.set(forwardedFor, [...timestamps.filter((item) => now - item < 10 * 60_000), now]);

    const input = (await request.json()) as BookingRequestInput;
    const errors = validateBookingRequest(input);
    if (errors.length > 0) {
      return NextResponse.json({ error: errors[0], errors }, { status: 400 });
    }

    const db = getAdminFirestore();
    const salonRef = db.doc(`publicSalons/${slug}`);
    let bookingId = "";

    await db.runTransaction(async (transaction) => {
      const salonSnapshot = await transaction.get(salonRef);
      if (!salonSnapshot.exists) {
        throw new Error("SALON_NOT_FOUND");
      }
      const salon = salonSnapshot.data() as PublicSalon;
      if (!salon.enabled) {
        throw new Error("SALON_DISABLED");
      }

      const service = salon.services.find((item) => item.id === input.serviceId);
      if (!service) {
        throw new Error("SERVICE_NOT_FOUND");
      }
      if (
        input.startMinutes < salon.openingMinutes ||
        input.startMinutes + service.durationMinutes > salon.closingMinutes
      ) {
        throw new Error("OUTSIDE_OPENING_HOURS");
      }

      const segmentIds = slotSegmentIds(input.date, input.startMinutes, service.durationMinutes);
      const lockRefs = segmentIds.map((segmentId) =>
        db.doc(`publicSalons/${slug}/slotLocks/${segmentId}`)
      );
      const lockSnapshots = await Promise.all(lockRefs.map((ref) => transaction.get(ref)));
      if (lockSnapshots.some((snapshot) => snapshot.exists)) {
        throw new Error("SLOT_TAKEN");
      }

      const appointments = await transaction.get(
        db
          .collection(`novabeautyUsers/${salon.ownerId}/appointments`)
          .where("date", ">=", Timestamp.fromDate(bookingStartDate(input.date, 0)))
          .where("date", "<", Timestamp.fromDate(new Date(bookingStartDate(input.date, 0).getTime() + 86400000)))
      );
      const requestedEnd = input.startMinutes + service.durationMinutes;
      const conflict = appointments.docs.some((document) => {
        const appointment = document.data();
        if (appointment.status === "Annullato") return false;
        const [hours, minutes] = String(appointment.startTime).split(":").map(Number);
        const existingStart = hours * 60 + minutes;
        const existingEnd = existingStart + Number(appointment.durationMinutes || 0);
        return input.startMinutes < existingEnd && requestedEnd > existingStart;
      });
      if (conflict) {
        throw new Error("SLOT_TAKEN");
      }

      const clientRef = db.collection(`novabeautyUsers/${salon.ownerId}/clients`).doc();
      const bookingRef = db.collection(`publicSalons/${slug}/bookings`).doc();
      const realAppointmentRef = db.collection(`novabeautyUsers/${salon.ownerId}/appointments`).doc();
      bookingId = bookingRef.id;
      const start = bookingStartDate(input.date, input.startMinutes);
      const customerName = input.customerName.trim();
      const customerPhone = normalizeItalianPhone(input.customerPhone);

      lockRefs.forEach((ref) => {
        transaction.set(ref, {
          bookingId,
          appointmentId: realAppointmentRef.id,
          date: input.date,
          createdAt: FieldValue.serverTimestamp()
        });
      });
      transaction.set(clientRef, {
        ownerId: salon.ownerId,
        syncId: clientRef.id,
        name: customerName,
        surname: "",
        phone: customerPhone,
        email: input.customerEmail?.trim() || "",
        birthDate: null,
        notes: input.notes?.trim() || null,
        photoUrl: null,
        lastVisit: null,
        appointmentsCount: 0,
        totalSpent: 0,
        source: "manual",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      transaction.set(realAppointmentRef, {
        ownerId: salon.ownerId,
        syncId: realAppointmentRef.id,
        date: Timestamp.fromDate(start),
        clientId: clientRef.id,
        clientNameSnapshot: customerName,
        serviceName: service.name,
        serviceId: service.id,
        price: service.price ?? 0,
        startTime: minutesToTime(input.startMinutes),
        endTime: minutesToTime(requestedEnd),
        durationMinutes: service.durationMinutes,
        notes: input.notes?.trim() || null,
        status: "Prenotato",
        reminderMinutes: 1440,
        notificationIdentifier: null,
        source: "public_booking",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      transaction.set(bookingRef, {
        ownerId: salon.ownerId,
        appointmentId: realAppointmentRef.id,
        clientId: clientRef.id,
        serviceId: service.id,
        serviceName: service.name,
        date: input.date,
        startMinutes: input.startMinutes,
        customerName,
        customerPhone,
        customerEmail: input.customerEmail?.trim() || null,
        status: "confirmed",
        createdAt: FieldValue.serverTimestamp()
      });
    });

    return NextResponse.json({ bookingId, status: "confirmed" }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      const statusByCode: Record<string, number> = {
        SALON_NOT_FOUND: 404,
        SALON_DISABLED: 404,
        SERVICE_NOT_FOUND: 400,
        OUTSIDE_OPENING_HOURS: 400,
        SLOT_TAKEN: 409
      };
      const status = statusByCode[error.message];
      if (status) {
        return NextResponse.json(
          {
            error:
              error.message === "SLOT_TAKEN"
                ? "Questo orario è appena stato prenotato. Scegline un altro."
                : "Prenotazione non disponibile."
          },
          { status }
        );
      }
    }
    return configurationResponse(error);
  }
}
