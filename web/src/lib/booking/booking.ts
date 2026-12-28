export type PublicBookingService = {
  id: string;
  name: string;
  durationMinutes: number;
  price: number | null;
};

export type BookingRequestInput = {
  serviceId: string;
  date: string;
  startMinutes: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
  website?: string;
};

export function isValidSalonSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 3 && slug.length <= 60;
}

export function normalizeItalianPhone(phone: string): string {
  return phone.replace(/[\s().-]/g, "");
}

export function validateBookingRequest(
  input: BookingRequestInput,
  now = new Date()
): string[] {
  const errors: string[] = [];

  if (input.website) {
    errors.push("Richiesta non valida.");
  }
  if (!input.serviceId) {
    errors.push("Seleziona un servizio.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    errors.push("Data non valida.");
  }
  if (!Number.isInteger(input.startMinutes) || input.startMinutes < 0 || input.startMinutes >= 24 * 60) {
    errors.push("Orario non valido.");
  }
  if (input.customerName.trim().length < 2 || input.customerName.trim().length > 80) {
    errors.push("Inserisci nome e cognome.");
  }

  const phone = normalizeItalianPhone(input.customerPhone);
  if (!/^\+?\d{8,15}$/.test(phone)) {
    errors.push("Inserisci un numero di telefono valido.");
  }
  if (input.customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail)) {
    errors.push("Email non valida.");
  }
  if ((input.notes?.length ?? 0) > 500) {
    errors.push("Note troppo lunghe.");
  }

  if (errors.length === 0) {
    const start = bookingStartDate(input.date, input.startMinutes);
    if (start.getTime() <= now.getTime()) {
      errors.push("Scegli un orario futuro.");
    }
    const maxDate = new Date(now.getTime() + 90 * 24 * 60 * 60_000);
    if (start.getTime() > maxDate.getTime()) {
      errors.push("Puoi prenotare al massimo con 90 giorni di anticipo.");
    }
  }

  return errors;
}

export function bookingStartDate(date: string, startMinutes: number): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, Math.floor(startMinutes / 60), startMinutes % 60);
}

export function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function slotSegmentIds(date: string, startMinutes: number, durationMinutes: number): string[] {
  const segmentMinutes = 15;
  const firstSegment = Math.floor(startMinutes / segmentMinutes) * segmentMinutes;
  const endMinutes = startMinutes + durationMinutes;
  const ids: string[] = [];

  for (let segment = firstSegment; segment < endMinutes; segment += segmentMinutes) {
    ids.push(`${date}_${segment}`);
  }
  return ids;
}

export function isRateLimited(
  timestamps: number[],
  now: number,
  limit = 5,
  windowMs = 10 * 60_000
): boolean {
  return timestamps.filter((timestamp) => now - timestamp < windowMs).length >= limit;
}
