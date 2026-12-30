"use client";

import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect, useState, type FormEvent } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Card } from "@/components/ui/Card";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { LoadingState } from "@/components/ui/LoadingState";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { TextAreaField } from "@/components/ui/TextAreaField";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import { createProfileCompletedNotification } from "@/lib/notifications/notifications";
import type { ProfileDocument } from "@/types/firestore";

type ProfileFormState = {
  aestheticMode: "centro_estetico" | "estetista_indipendente";
  workLocation: "studio" | "domicilio" | "entrambi";
  openingTime: string;
  closingTime: string;
  defaultTravelBufferMinutes: string;
  rooms: string;
  operators: string;
  businessName: string;
  ownerName: string;
  phone: string;
  address: string;
  email: string;
  description: string;
};

const initialForm: ProfileFormState = {
  aestheticMode: "centro_estetico",
  workLocation: "studio",
  openingTime: "09:00",
  closingTime: "19:00",
  defaultTravelBufferMinutes: "20",
  rooms: "Cabina 1",
  operators: "",
  businessName: "",
  ownerName: "",
  phone: "",
  address: "",
  email: "",
  description: ""
};

export function ProfileForm() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState<ProfileFormState>(initialForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let isActive = true;

    async function loadProfile() {
      if (!user) {
        return;
      }

      setIsLoading(true);
      setError("");

      try {
        const profileRef = doc(db, profilePath(user.uid));
        const snapshot = await getDoc(profileRef);
        const data = snapshot.exists() ? (snapshot.data() as Partial<ProfileDocument>) : null;

        if (!isActive) {
          return;
        }

        setForm({
          aestheticMode: data?.aestheticMode ?? "centro_estetico",
          workLocation: data?.workLocation ?? "studio",
          openingTime: data?.openingTime ?? "09:00",
          closingTime: data?.closingTime ?? "19:00",
          defaultTravelBufferMinutes: String(data?.defaultTravelBufferMinutes ?? 20),
          rooms: data?.rooms?.join(", ") ?? "Cabina 1",
          operators: data?.operators?.join(", ") ?? "",
          businessName: data?.businessName ?? "",
          ownerName: data?.ownerName ?? data?.displayName ?? user.displayName ?? "",
          phone: data?.phone ?? "",
          address: data?.address ?? "",
          email: data?.email ?? user.email ?? "",
          description: data?.description ?? ""
        });
      } catch (loadError) {
        console.error("Profile load failed", loadError);
        if (isActive) {
          setError("Non siamo riusciti a caricare il profilo. Controlla la connessione e riprova.");
          showToast("Non siamo riusciti a caricare il profilo.", "error");
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      isActive = false;
    };
  }, [showToast, user]);

  function updateField(field: keyof ProfileFormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSuccess("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user) {
      setError("Sessione non valida. Accedi di nuovo per salvare il profilo.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccess("");

    try {
      await setDoc(
        doc(db, profilePath(user.uid)),
        {
          ownerId: user.uid,
          businessName: form.businessName.trim(),
          ownerName: form.ownerName.trim(),
          displayName: form.ownerName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          email: form.email.trim(),
          description: form.description.trim(),
          businessType: "estetica",
          aestheticMode: form.aestheticMode,
          workLocation: form.aestheticMode === "centro_estetico" ? "studio" : form.workLocation,
          openingTime: form.openingTime,
          closingTime: form.closingTime,
          defaultTravelBufferMinutes: Math.max(0, Math.min(180, Number(form.defaultTravelBufferMinutes) || 0)),
          rooms: form.rooms.split(",").map((item) => item.trim()).filter(Boolean),
          operators: form.operators.split(",").map((item) => item.trim()).filter(Boolean),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      setSuccess("Profilo salvato correttamente.");
      showToast("Profilo salvato correttamente.");
      createProfileCompletedNotification(user.uid).catch((notificationError) => {
        console.error("Profile completed notification failed", notificationError);
      });
    } catch (saveError) {
      console.error("Profile save failed", saveError);
      setError("Non siamo riusciti a salvare il profilo. Controlla i dati e riprova.");
      showToast("Non siamo riusciti a salvare il profilo.", "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <Card>
        <LoadingState label="Caricamento profilo..." />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-5">
        <div>
          <h2 className="text-[20px] font-semibold">Dati attivita&apos;</h2>
          <p className="mt-1 text-[14px] text-beauty-muted">
            Queste informazioni personalizzano Beauty&Souls e restano nel namespace della tua app.
          </p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Modalità attività</span>
              <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.aestheticMode} onChange={(event) => updateField("aestheticMode", event.target.value)} disabled={isSubmitting}>
                <option value="centro_estetico">Centro estetico</option>
                <option value="estetista_indipendente">Estetista indipendente</option>
              </select>
            </label>
            {form.aestheticMode === "estetista_indipendente" ? (
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Dove lavori</span>
                <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.workLocation} onChange={(event) => updateField("workLocation", event.target.value)} disabled={isSubmitting}>
                  <option value="studio">Ricevo a casa / studio</option>
                  <option value="domicilio">Vado a domicilio</option>
                  <option value="entrambi">Entrambe</option>
                </select>
              </label>
            ) : null}
            <FormField label="Inizio giornata" name="openingTime" type="time" value={form.openingTime} onChange={(event) => updateField("openingTime", event.target.value)} disabled={isSubmitting} />
            <FormField label="Fine giornata" name="closingTime" type="time" value={form.closingTime} onChange={(event) => updateField("closingTime", event.target.value)} disabled={isSubmitting} />
            {form.aestheticMode === "centro_estetico" ? (
              <>
                <FormField label="Cabine (separate da virgola)" name="rooms" value={form.rooms} onChange={(event) => updateField("rooms", event.target.value)} placeholder="Cabina 1, Cabina 2" disabled={isSubmitting} />
                <FormField label="Operatrici (separate da virgola)" name="operators" value={form.operators} onChange={(event) => updateField("operators", event.target.value)} placeholder="Giulia, Martina" disabled={isSubmitting} />
              </>
            ) : (
              <FormField label="Tempo spostamento predefinito (minuti)" name="defaultTravelBufferMinutes" type="number" min={0} max={180} step={5} value={form.defaultTravelBufferMinutes} onChange={(event) => updateField("defaultTravelBufferMinutes", event.target.value)} disabled={isSubmitting} />
            )}
            <FormField
              label="Nome attivita'"
              name="businessName"
              value={form.businessName}
              onChange={(event) => updateField("businessName", event.target.value)}
              placeholder="Nome del tuo studio"
              disabled={isSubmitting}
              required
            />
            <FormField
              label="Nome titolare"
              name="ownerName"
              value={form.ownerName}
              onChange={(event) => updateField("ownerName", event.target.value)}
              placeholder="Nome e cognome"
              disabled={isSubmitting}
              required
            />
            <FormField
              label="Telefono"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
              placeholder="+39 333 000 0000"
              disabled={isSubmitting}
            />
            <FormField
              label="Email"
              name="email"
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              placeholder="studio@example.com"
              disabled={isSubmitting}
            />
          </div>

          <FormField
            label="Indirizzo"
            name="address"
            value={form.address}
            onChange={(event) => updateField("address", event.target.value)}
            placeholder="Via, citta', provincia"
            disabled={isSubmitting}
          />

          <TextAreaField
            label="Descrizione breve"
            name="description"
            value={form.description}
            onChange={(event) => updateField("description", event.target.value)}
            placeholder="Racconta in poche parole stile, servizi e identita' del tuo centro."
            disabled={isSubmitting}
          />

          {error ? <ErrorMessage message={error} /> : null}
          {success ? <SuccessMessage message={success} /> : null}

          <PrimaryButton type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvataggio..." : "Salva profilo"}
          </PrimaryButton>
        </form>
      </Card>

      <LogoutButton />
    </div>
  );
}
