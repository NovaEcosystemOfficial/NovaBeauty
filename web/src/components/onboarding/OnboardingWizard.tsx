"use client";

import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  ArrowLeft,
  Building2,
  CalendarHeart,
  MonitorSmartphone,
  RefreshCw,
  Sparkles,
  UserRound,
  UsersRound
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import { acceptTeamInvite, fetchTeamMe, type PendingInvite } from "@/lib/team/team-client";
import { teamRoleLabels } from "@/lib/team/team-membership";
import { cn } from "@/lib/utils/cn";
import type { ProfileDocument } from "@/types/firestore";

type Mode = "estetista_indipendente" | "centro_estetico";
type Phase = "intro" | "role" | "setup" | "employee";

const introSlides = [
  {
    eyebrow: "Agenda sempre con te",
    title: "Il tuo lavoro, senza caos",
    text: "Agenda, clienti e trattamenti sempre con te, ovunque lavori.",
    icon: CalendarHeart
  },
  {
    eyebrow: "Scheda cliente completa",
    title: "Ogni cliente, ricordata davvero",
    text: "Scheda, allergie, preferenze, pacchetti e richiami: tutto in un unico posto.",
    icon: Sparkles
  },
  {
    eyebrow: "Desktop + PWA team",
    title: "Un’app per te, una per il tuo team",
    text: "Se lavori da sola hai tutto sul telefono. Se hai un centro, il desktop organizza e ogni dipendente vede solo i suoi appuntamenti.",
    icon: MonitorSmartphone
  }
] as const;

const primaryBtn =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#173f35] px-7 py-3 font-bold text-white shadow-[0_14px_30px_rgba(23,63,53,0.25)] transition active:scale-[0.98] disabled:opacity-60";
const secondaryBtn =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-[#173f35]/25 bg-white/70 px-5 py-3 font-bold text-[#173f35] transition active:scale-[0.98] disabled:opacity-60";

export function OnboardingWizard({
  userId,
  profile,
  pendingInvites = [],
  onTeamReload,
  onDone,
  replay = false
}: {
  userId: string;
  profile: Partial<ProfileDocument> | null;
  pendingInvites?: PendingInvite[];
  onTeamReload?: () => Promise<void> | void;
  onDone: () => void;
  replay?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [introStep, setIntroStep] = useState(0);
  const [mode, setMode] = useState<Mode>(profile?.aestheticMode ?? "estetista_indipendente");
  const [businessName, setBusinessName] = useState(profile?.businessName ?? "");
  const [workLocation, setWorkLocation] = useState<"studio" | "domicilio" | "entrambi">(
    profile?.workLocation ?? "studio"
  );
  const [rooms, setRooms] = useState(profile?.rooms?.join(", ") || "Cabina 1");
  const [openingTime, setOpeningTime] = useState(profile?.openingTime ?? "09:00");
  const [closingTime, setClosingTime] = useState(profile?.closingTime ?? "19:00");
  const [invites, setInvites] = useState<PendingInvite[]>(pendingInvites);
  const [checkedInvites, setCheckedInvites] = useState(pendingInvites.length > 0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const { user } = useAuth();
  const slide = introSlides[introStep];
  const SlideIcon = slide.icon;

  function rememberView(view: "own" | "employee") {
    window.localStorage.setItem(`beautysouls-phone-view-${userId}`, view);
  }

  async function checkInvites() {
    if (!user) return;
    setIsSaving(true);
    setError("");
    try {
      const team = await fetchTeamMe(user);
      setInvites(team.pendingInvites);
      setCheckedInvites(true);
      await onTeamReload?.();
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : "Controllo inviti non riuscito.");
    } finally {
      setIsSaving(false);
    }
  }

  async function acceptInvite(invite: PendingInvite) {
    if (!user) return;
    setIsSaving(true);
    setError("");
    try {
      await acceptTeamInvite(user, invite.ownerUid, invite.operatorId);
      await setDoc(
        doc(db, profilePath(userId)),
        { onboardingSkippedAt: serverTimestamp(), updatedAt: serverTimestamp() },
        { merge: true }
      );
      rememberView("employee");
      await onTeamReload?.();
      onDone();
      window.location.reload();
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "Collegamento al centro non riuscito.");
    } finally {
      setIsSaving(false);
    }
  }

  async function skip() {
    if (replay) { onDone(); return; }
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
    if (replay && !window.confirm("Confermi di aggiornare ruolo e configurazione con queste scelte? I dati esistenti non vengono cancellati.")) return;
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
      rememberView("own");
      onDone();
    } catch (saveError) {
      console.error("Onboarding save failed", saveError);
      setError("Non siamo riusciti a salvare la configurazione. Riprova.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      className="fixed inset-0 z-50 overflow-y-auto bg-[#fff8ec] text-[#173f35]"
      aria-label="Configurazione iniziale Beauty&Souls"
    >
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <p className="text-sm font-black uppercase tracking-[0.18em]">
            Beauty<span className="text-[#b4862d]">&amp;Souls</span>
          </p>
          {replay ? (
            <button type="button" className="min-h-11 rounded-full px-4 font-bold underline decoration-[#c49a3a] decoration-2 underline-offset-4" onClick={onDone}>
              Chiudi
            </button>
          ) : phase === "intro" ? (
            <button type="button" className="min-h-11 rounded-full px-4 font-bold underline decoration-[#c49a3a] decoration-2 underline-offset-4" onClick={() => setPhase("role")}>
              Salta
            </button>
          ) : null}
        </header>

        {phase === "intro" ? (
          <div className="flex flex-1 flex-col justify-center py-8">
            <div className="mx-auto grid size-24 place-items-center rounded-[32px] bg-[#173f35] text-[#f4d58a] shadow-[0_24px_55px_rgba(23,63,53,0.25)]">
              <SlideIcon className="size-12" aria-hidden="true" />
            </div>
            <p className="mt-8 text-center text-sm font-bold uppercase tracking-[0.16em] text-[#b4862d]">{slide.eyebrow}</p>
            <h1 className="mt-3 text-center text-4xl font-black leading-[1.05] sm:text-5xl">{slide.title}</h1>
            <p className="mx-auto mt-4 max-w-xl text-center text-lg leading-relaxed text-[#173f35]/75">{slide.text}</p>
            <p className="mt-4 text-center text-sm font-medium text-[#173f35]/60" role="status">
              Schermata {introStep + 1} di {introSlides.length}
            </p>
            <div className="mt-8 flex items-center justify-center gap-2" role="group" aria-label="Vai a una schermata dell’introduzione">
              {introSlides.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`Schermata ${index + 1}: ${item.title}`}
                  aria-current={index === introStep ? "step" : undefined}
                  onClick={() => setIntroStep(index)}
                  className="min-h-11 rounded-full px-2"
                >
                  <span className={cn("block h-2.5 rounded-full", index === introStep ? "w-12 bg-[#173f35]" : "w-8 bg-[#173f35]/25")} />
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <button type="button" className={secondaryBtn} disabled={introStep === 0} onClick={() => setIntroStep(introStep - 1)}>
                Indietro
              </button>
              <button
                type="button"
                className={primaryBtn}
                onClick={() => (introStep >= introSlides.length - 1 ? setPhase("role") : setIntroStep(introStep + 1))}
              >
                {introStep >= introSlides.length - 1 ? "Scegli come lavori" : "Continua"}
              </button>
            </div>
          </div>
        ) : null}

        {phase === "role" ? (
          <div className="flex flex-1 flex-col justify-center py-8">
            <h1 className="text-4xl font-black leading-tight">Come lavori?</h1>
            <p className="mt-3 text-lg leading-relaxed text-[#173f35]/75">
              Ogni ruolo ha la sua esperienza separata. Puoi correggerla in seguito da Studio, senza perdere dati.
            </p>
            {invites.length > 0 ? (
              <div className="mt-5 rounded-[24px] border border-[#c49a3a]/50 bg-white/80 p-4" role="status">
                <p className="font-black">Hai un invito come dipendente da {invites[0].businessName}.</p>
                <p className="mt-1 text-[15px] text-[#173f35]/75">Scegli “Lavoro in un centro” per accettarlo.</p>
              </div>
            ) : null}
            <div className="mt-6 grid gap-3" role="group" aria-label="Scegli come lavori">
              <button type="button" className="min-h-28 rounded-[28px] border border-[#e8d9bd] bg-white p-5 text-left shadow-sm transition active:scale-[0.99]" onClick={() => { setMode("estetista_indipendente"); setPhase("setup"); }}>
                <UserRound className="size-8 text-[#b4862d]" aria-hidden="true" />
                <span className="mt-3 block text-[22px] font-black">Lavoro da sola</span>
                <span className="mt-1 block leading-6 text-[#173f35]/70">Estetista indipendente: studio, domicilio o entrambi. Gestionale completo sul telefono.</span>
              </button>
              <button type="button" className="min-h-28 rounded-[28px] border border-[#e8d9bd] bg-white p-5 text-left shadow-sm transition active:scale-[0.99]" onClick={() => { setMode("centro_estetico"); setPhase("setup"); }}>
                <Building2 className="size-8 text-[#b4862d]" aria-hidden="true" />
                <span className="mt-3 block text-[22px] font-black">Ho un centro estetico</span>
                <span className="mt-1 block leading-6 text-[#173f35]/70">Gestionale completo su desktop; telefono companion e dipendenti con la loro vista.</span>
              </button>
              <button type="button" className="min-h-28 rounded-[28px] border border-[#e8d9bd] bg-white p-5 text-left shadow-sm transition active:scale-[0.99]" onClick={() => setPhase("employee")}>
                <UsersRound className="size-8 text-[#b4862d]" aria-hidden="true" />
                <span className="mt-3 block text-[22px] font-black">Lavoro in un centro</span>
                <span className="mt-1 block leading-6 text-[#173f35]/70">Dipendente: solo i tuoi appuntamenti assegnati, cabina e trattamento.</span>
              </button>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" className={secondaryBtn} disabled={isSaving} onClick={() => void skip()}>Salta per ora</button>
            </div>
            {error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
          </div>
        ) : null}

        {phase === "setup" ? (
          <div className="flex flex-1 flex-col justify-center py-8">
            <button type="button" className="mb-5 inline-flex min-h-11 items-center gap-2 self-start font-bold" onClick={() => setPhase("role")}>
              <ArrowLeft className="size-5" aria-hidden="true" /> Indietro
            </button>
            <h1 className="text-4xl font-black leading-tight">
              {mode === "centro_estetico" ? "Configura il tuo centro" : "Configura la tua attività"}
            </h1>
            <p className="mt-3 text-lg leading-relaxed text-[#173f35]/75">
              {mode === "centro_estetico"
                ? "Il gestionale completo resta su desktop. Da Studio inviti le dipendenti: ognuna vedrà solo i suoi appuntamenti sul telefono."
                : "Due informazioni e la dashboard diventa davvero tua. Puoi cambiarle in Studio."}
            </p>
            <form className="mt-6 space-y-4 rounded-[28px] border border-[#e8d9bd] bg-white p-5 shadow-sm" onSubmit={save}>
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
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Inizio giornata" name="openingTime" type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required />
                <FormField label="Fine giornata" name="closingTime" type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required />
              </div>
              {error ? <ErrorMessage message={error} /> : null}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primaryBtn} disabled={isSaving}>{isSaving ? "Salvataggio..." : "Salva e inizia"}</button>
                <button type="button" className={secondaryBtn} disabled={isSaving} onClick={() => void skip()}>Salta per ora</button>
              </div>
            </form>
          </div>
        ) : null}

        {phase === "employee" ? (
          <div className="flex flex-1 flex-col justify-center py-8">
            <button type="button" className="mb-5 inline-flex min-h-11 items-center gap-2 self-start font-bold" onClick={() => setPhase("role")}>
              <ArrowLeft className="size-5" aria-hidden="true" /> Indietro
            </button>
            <UsersRound className="size-12 text-[#b4862d]" aria-hidden="true" />
            <h1 className="mt-4 text-4xl font-black leading-tight">La tua agenda da dipendente</h1>
            <p className="mt-3 text-lg leading-relaxed text-[#173f35]/75">
              Vedrai solo i tuoi appuntamenti assegnati, con cabina e trattamento. Niente incassi, statistiche o magazzino del centro.
            </p>
            <div className="mt-6 space-y-3">
              {invites.map((invite) => (
                <div key={`${invite.ownerUid}-${invite.operatorId}`} className="rounded-[24px] border border-[#e8d9bd] bg-white p-5 shadow-sm">
                  <p className="text-[20px] font-black">{invite.businessName}</p>
                  <p className="mt-1 text-[#173f35]/70">{invite.displayName} · {teamRoleLabels[invite.role]}</p>
                  <button type="button" className={`${primaryBtn} mt-4`} disabled={isSaving} onClick={() => void acceptInvite(invite)}>
                    {isSaving ? "Accettazione..." : "Accetta invito"}
                  </button>
                </div>
              ))}
              {invites.length === 0 ? (
                <div className="rounded-[24px] border border-dashed border-[#c49a3a]/60 bg-white/70 p-5">
                  <p className="leading-6 text-[#173f35]/75">
                    Per entrare, la titolare deve invitarti da Studio → Dipendenti con la stessa email di questo account.
                  </p>
                  <button type="button" className={`${primaryBtn} mt-4`} disabled={isSaving} onClick={() => void checkInvites()}>
                    <RefreshCw className={cn("size-5", isSaving && "animate-spin")} aria-hidden="true" />
                    {isSaving ? "Controllo..." : "Controlla inviti"}
                  </button>
                  {checkedInvites ? <p className="mt-3 font-semibold text-[#173f35]/70">Nessun invito trovato per questa email.</p> : null}
                </div>
              ) : null}
            </div>
            {error ? <div className="mt-4"><ErrorMessage message={error} /></div> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
