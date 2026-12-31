"use client";

import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { Building2, Sparkles, UserRound, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import { acceptTeamInvite, fetchTeamMe } from "@/lib/team/team-client";
import { cn } from "@/lib/utils/cn";
import type { ProfileDocument } from "@/types/firestore";

type Mode = "estetista_indipendente" | "centro_estetico";

export function OnboardingWizard({
  userId,
  profile,
  onDone
}: {
  userId: string;
  profile: Partial<ProfileDocument> | null;
  onDone: () => void;
}) {
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<Mode>(profile?.aestheticMode ?? "estetista_indipendente");
  const [businessName, setBusinessName] = useState(profile?.businessName ?? "");
  const [workLocation, setWorkLocation] = useState<"studio" | "domicilio" | "entrambi">(
    profile?.workLocation ?? "studio"
  );
  const [rooms, setRooms] = useState(profile?.rooms?.join(", ") || "Cabina 1");
  const [openingTime, setOpeningTime] = useState(profile?.openingTime ?? "09:00");
  const [closingTime, setClosingTime] = useState(profile?.closingTime ?? "19:00");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const { user } = useAuth();

  async function joinAsEmployee() {
    if (!user) return;
    setIsSaving(true);
    setError("");
    try {
      const team = await fetchTeamMe(user);
      const invite = team.pendingInvites[0];
      if (!invite) {
        setError(
          "Nessun invito trovato per la tua email. Chiedi alla titolare di invitarti da Studio → Dipendenti con questa stessa email, poi riprova."
        );
        return;
      }
      await acceptTeamInvite(user, invite.ownerUid, invite.operatorId);
      await setDoc(
        doc(db, profilePath(userId)),
        { onboardingSkippedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      );
      onDone();
      window.location.reload();
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "Collegamento al centro non riuscito.");
    } finally {
      setIsSaving(false);
    }
  }

  async function skip() {
    setIsSaving(true);
    setError("");
    try {
      await setDoc(
        doc(db, profilePath(userId)),
        { onboardingSkippedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      );
      onDone();
    } catch (skipError) {
      console.error("Onboarding skip failed", skipError);
      setError("Non siamo riusciti a salvare la scelta. Riprova.");
    } finally {
      setIsSaving(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!businessName.trim()) {
      setError("Inserisci il nome della tua attività.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      await setDoc(
        doc(db, profilePath(userId)),
        {
          ownerId: userId,
          businessName: businessName.trim(),
          businessType: "estetica",
          aestheticMode: mode,
          workLocation: mode === "centro_estetico" ? "studio" : workLocation,
          rooms:
            mode === "centro_estetico"
              ? rooms.split(",").map((item) => item.trim()).filter(Boolean)
              : profile?.rooms ?? [],
          openingTime,
          closingTime,
          openingHours: `${openingTime}–${closingTime}`,
          onboardingCompleted: true,
          onboardingSkippedAt: null,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      onDone();
    } catch (saveError) {
      console.error("Onboarding save failed", saveError);
      setError("Non siamo riusciti a salvare la configurazione. Riprova.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-[32px] border border-beauty-primary/30 bg-beauty-elevated/95 p-5 shadow-beauty-soft" aria-label="Configurazione iniziale">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-beauty-primary text-white shadow-beauty">
          <Sparkles className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] font-black uppercase tracking-[0.16em] text-beauty-primary">
            Benvenuta in Beauty&amp;Souls · {step}/2
          </p>
          <h2 className="mt-1 text-[26px] font-black leading-tight text-beauty-text">
            {step === 1 ? "Come lavori?" : "Configura la tua attività"}
          </h2>
          <p className="mt-2 text-[15px] leading-6 text-beauty-muted">
            {step === 1
              ? "Adattiamo agenda, cabine e domicilio al tuo modo di lavorare."
              : "Due informazioni e la dashboard diventa davvero tua. Puoi cambiarle in Studio."}
          </p>
        </div>
      </div>

      {step === 1 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <button type="button" onClick={() => setMode("estetista_indipendente")} aria-pressed={mode === "estetista_indipendente"} className={cn("min-h-32 rounded-[24px] border p-4 text-left transition active:scale-[0.99]", mode === "estetista_indipendente" ? "border-beauty-primary bg-beauty-primary/12" : "border-beauty-border/70 bg-beauty-card/70")}>
            <UserRound className="size-7 text-beauty-primary" aria-hidden="true" />
            <span className="mt-3 block text-[18px] font-black text-beauty-text">Lavoro da sola</span>
            <span className="mt-1 block text-[14px] leading-5 text-beauty-muted">Estetista indipendente: studio, domicilio o entrambi, tutto sul telefono.</span>
          </button>
          <button type="button" onClick={() => setMode("centro_estetico")} aria-pressed={mode === "centro_estetico"} className={cn("min-h-32 rounded-[24px] border p-4 text-left transition active:scale-[0.99]", mode === "centro_estetico" ? "border-beauty-primary bg-beauty-primary/12" : "border-beauty-border/70 bg-beauty-card/70")}>
            <Building2 className="size-7 text-beauty-primary" aria-hidden="true" />
            <span className="mt-3 block text-[18px] font-black text-beauty-text">Ho un centro estetico</span>
            <span className="mt-1 block text-[14px] leading-5 text-beauty-muted">Gestionale completo su desktop; sul telefono companion e vista per le dipendenti.</span>
          </button>
          <button type="button" onClick={() => void joinAsEmployee()} disabled={isSaving} className="min-h-32 rounded-[24px] border border-beauty-border/70 bg-beauty-card/70 p-4 text-left transition active:scale-[0.99] disabled:opacity-60">
            <UsersRound className="size-7 text-beauty-primary" aria-hidden="true" />
            <span className="mt-3 block text-[18px] font-black text-beauty-text">Lavoro in un centro</span>
            <span className="mt-1 block text-[14px] leading-5 text-beauty-muted">La titolare ti ha invitata con questa email? Tocca qui per collegarti e vedere solo i tuoi appuntamenti.</span>
          </button>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <PrimaryButton type="button" onClick={() => setStep(2)} disabled={isSaving}>Continua</PrimaryButton>
            <SecondaryButton type="button" onClick={() => void skip()} disabled={isSaving}>Salta per ora</SecondaryButton>
          </div>
        </div>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={save}>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Nome attività" name="businessName" value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="Es. Studio Bellezza" required />
            {mode === "estetista_indipendente" ? (
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Dove lavori</span>
                <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={workLocation} onChange={(event) => setWorkLocation(event.target.value as typeof workLocation)}>
                  <option value="studio">Ricevo a casa / studio</option>
                  <option value="domicilio">Vado a domicilio</option>
                  <option value="entrambi">Entrambe</option>
                </select>
              </label>
            ) : (
              <FormField label="Cabine (separate da virgola)" name="rooms" value={rooms} onChange={(event) => setRooms(event.target.value)} placeholder="Cabina 1, Cabina 2" />
            )}
            <FormField label="Inizio giornata" name="openingTime" type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required />
            <FormField label="Fine giornata" name="closingTime" type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required />
          </div>
          {error ? <ErrorMessage message={error} /> : null}
          <div className="flex flex-wrap gap-2">
            <PrimaryButton type="submit" disabled={isSaving}>{isSaving ? "Salvataggio..." : "Salva e inizia"}</PrimaryButton>
            <SecondaryButton type="button" onClick={() => setStep(1)} disabled={isSaving}>Indietro</SecondaryButton>
            <SecondaryButton type="button" onClick={() => void skip()} disabled={isSaving}>Salta per ora</SecondaryButton>
          </div>
        </form>
      )}
      {step === 1 && error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
    </section>
  );
}
