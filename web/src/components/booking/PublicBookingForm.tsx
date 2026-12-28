"use client";

import { CalendarCheck2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { minutesToTime, type PublicBookingService } from "@/lib/booking/booking";
import { formatEuroAmount } from "@/lib/utils/currency";

type SalonResponse = {
  businessName: string;
  description: string;
  phone: string;
  services: PublicBookingService[];
  slots: number[];
  error?: string;
};

export function PublicBookingForm({ slug }: { slug: string }) {
  const [salon, setSalon] = useState<SalonResponse | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startMinutes, setStartMinutes] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSalon = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const query = serviceId ? `?date=${date}&serviceId=${encodeURIComponent(serviceId)}` : "";
      const response = await fetch(`/api/booking/${slug}${query}`, { cache: "no-store" });
      const data = (await response.json()) as SalonResponse;
      if (!response.ok) {
        throw new Error(data.error || "Prenotazioni non disponibili.");
      }
      setSalon(data);
      if (!serviceId && data.services[0]) {
        setServiceId(data.services[0].id);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Prenotazioni non disponibili.");
    } finally {
      setIsLoading(false);
    }
  }, [date, serviceId, slug]);

  useEffect(() => {
    void loadSalon();
  }, [loadSalon]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startMinutes === null) {
      setError("Seleziona un orario disponibile.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/booking/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId,
          date,
          startMinutes,
          customerName,
          customerPhone,
          customerEmail,
          notes,
          website
        })
      });
      const data = (await response.json()) as { bookingId?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Prenotazione non riuscita.");
      }
      setSuccess(`Prenotazione confermata per il ${date} alle ${minutesToTime(startMinutes)}.`);
      setStartMinutes(null);
      await loadSalon();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Prenotazione non riuscita.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading && !salon) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!salon) {
    return <EmptyState title="Prenotazioni non disponibili" description={error || "Riprova più tardi."} />;
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-beauty-primary">Prenota online</p>
        <h1 className="text-[32px] font-bold leading-tight text-beauty-text">{salon.businessName}</h1>
        {salon.description ? <p className="text-[15px] text-beauty-muted">{salon.description}</p> : null}
      </header>

      <Card>
        <form className="space-y-5" onSubmit={handleSubmit}>
          <label className="block space-y-2 text-[15px] font-medium">
            <span>Servizio</span>
            <select
              className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none"
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value);
                setStartMinutes(null);
              }}
              required
            >
              {salon.services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} · {service.durationMinutes} min
                  {service.price !== null ? ` · ${formatEuroAmount(service.price)}` : ""}
                </option>
              ))}
            </select>
          </label>

          <FormField
            label="Data"
            name="date"
            type="date"
            min={new Date().toISOString().slice(0, 10)}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setStartMinutes(null);
            }}
            required
          />

          <div className="space-y-2">
            <p className="text-[15px] font-medium">Orari disponibili</p>
            {salon.slots.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {salon.slots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setStartMinutes(slot)}
                    className={`h-11 rounded-beauty border text-[14px] font-semibold ${
                      startMinutes === slot
                        ? "border-beauty-primary bg-beauty-primary text-white"
                        : "border-beauty-border bg-beauty-card text-beauty-text"
                    }`}
                  >
                    {minutesToTime(slot)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-beauty-muted">Nessun orario disponibile per questa data.</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nome e cognome" name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required />
            <FormField label="Telefono" name="customerPhone" type="tel" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} required />
          </div>
          <FormField label="Email (facoltativa)" name="customerEmail" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} />
          <FormField label="Note (facoltative)" name="notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          <input
            aria-hidden="true"
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />

          {error ? <ErrorMessage message={error} /> : null}
          {success ? <SuccessMessage message={success} /> : null}
          <PrimaryButton type="submit" disabled={isSubmitting || startMinutes === null} className="w-full">
            <CalendarCheck2 className="size-5" aria-hidden="true" />
            {isSubmitting ? "Conferma in corso..." : "Conferma prenotazione"}
          </PrimaryButton>
        </form>
      </Card>
    </div>
  );
}
