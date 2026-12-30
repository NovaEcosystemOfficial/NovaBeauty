"use client";

import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { CalendarClock, Copy } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import { isValidSalonSlug } from "@/lib/booking/booking";
import { db } from "@/lib/firebase/client";
import { profilePath, servicesPath } from "@/lib/firebase/paths";
import type { ProfileDocument, ServiceDocument } from "@/types/firestore";

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function BookingSettingsPanel() {
  const { user } = useAuth();
  const [slug, setSlug] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [openingTime, setOpeningTime] = useState("09:00");
  const [closingTime, setClosingTime] = useState("19:00");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      const profileSnapshot = await getDoc(doc(db, profilePath(user!.uid)));
      if (!cancelled && profileSnapshot.exists()) {
        const profile = profileSnapshot.data() as ProfileDocument & {
          bookingSlug?: string;
          bookingEnabled?: boolean;
        };
        setSlug(profile.bookingSlug ?? "");
        setEnabled(Boolean(profile.bookingEnabled));
      }
    }

    void load().catch((loadError) => console.error("Booking settings load failed", loadError));
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    const normalizedSlug = slug.trim().toLowerCase();
    if (!isValidSalonSlug(normalizedSlug)) {
      setError("Usa solo lettere minuscole, numeri e trattini, almeno 3 caratteri.");
      return;
    }
    if (timeToMinutes(closingTime) <= timeToMinutes(openingTime)) {
      setError("L'orario di chiusura deve essere dopo l'apertura.");
      return;
    }

    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const [profileSnapshot, servicesSnapshot] = await Promise.all([
        getDoc(doc(db, profilePath(user.uid))),
        getDocs(collection(db, servicesPath(user.uid)))
      ]);
      const profile = profileSnapshot.data() as ProfileDocument | undefined;
      const services = servicesSnapshot.docs
        .map((document) => ({ id: document.id, ...(document.data() as ServiceDocument) }))
        .filter((service) => service.active !== false && service.durationMinutes)
        .map((service) => ({
          id: service.id,
          name: service.name,
          durationMinutes: service.durationMinutes as number,
          price: service.price
        }));

      if (enabled && services.length === 0) {
        throw new Error("Aggiungi almeno un servizio attivo con durata prima di attivare il booking.");
      }

      await setDoc(
        doc(db, `publicSalons/${normalizedSlug}`),
        {
          ownerId: user.uid,
          businessName: profile?.businessName || "Beauty&Souls",
          description: profile?.description || "",
          phone: profile?.phone || "",
          enabled,
          openingMinutes: timeToMinutes(openingTime),
          closingMinutes: timeToMinutes(closingTime),
          services,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      await setDoc(
        doc(db, profilePath(user.uid)),
        { bookingSlug: normalizedSlug, bookingEnabled: enabled, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setSuccess(enabled ? "Pagina prenotazioni pubblicata." : "Prenotazioni online disattivate.");
    } catch (saveError) {
      console.error("Booking settings save failed", saveError);
      setError(
        saveError instanceof Error && saveError.message
          ? saveError.message
          : "Non siamo riusciti a salvare le prenotazioni online. Verifica le regole Firebase per publicSalons."
      );
    } finally {
      setIsSaving(false);
    }
  }

  const publicUrl = slug ? `${typeof window !== "undefined" ? window.location.origin : ""}/book/${slug}` : "";

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-primary/12 text-beauty-primary">
          <CalendarClock className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-[16px] font-bold text-beauty-text">Prenotazioni online</h3>
          <p className="mt-1 text-[13px] leading-5 text-beauty-muted">
            Pubblica servizi e disponibilità su una pagina del centro. Le prenotazioni confermate entrano
            direttamente in agenda.
          </p>
        </div>
      </div>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <FormField
          label="Nome pagina"
          name="bookingSlug"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          placeholder="es. studio-bellezza-roma"
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Apertura" name="openingTime" type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required />
          <FormField label="Chiusura" name="closingTime" type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required />
        </div>
        <label className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-medium text-beauty-text">Attiva prenotazioni online</span>
          <input type="checkbox" className="size-5 accent-beauty-primary" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        </label>
        {publicUrl ? (
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 rounded-beauty border border-beauty-border bg-beauty-card px-3 py-2 text-left text-[13px] text-beauty-muted"
            onClick={() => void navigator.clipboard?.writeText(publicUrl)}
          >
            <span className="truncate">{publicUrl}</span>
            <Copy className="size-4 shrink-0" aria-hidden="true" />
          </button>
        ) : null}
        {error ? <ErrorMessage message={error} /> : null}
        {success ? <SuccessMessage message={success} /> : null}
        <PrimaryButton type="submit" disabled={isSaving}>
          {isSaving ? "Salvataggio..." : "Salva prenotazioni online"}
        </PrimaryButton>
      </form>
    </Card>
  );
}
