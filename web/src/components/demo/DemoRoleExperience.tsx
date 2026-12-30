"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  clampDemoIntroStep,
  completeDemoAppointment,
  DEMO_INTRO_SLIDE_COUNT,
  employeeNotificationPreview,
  getEmployeeAppointments,
  getNextEmployeeAppointment,
  packageRemainingSessions,
  reportDemoAppointmentIssue,
  startDemoAppointment,
  type DemoAppointment,
  type DemoRole,
  type DemoState
} from "@/lib/demo/demo-data";
import { appointmentEndTime } from "@/lib/scheduling/appointment-conflicts";

const cardClass = "rounded-beauty-lg border border-beauty-border bg-beauty-surface p-5 shadow-beauty-soft";
const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-[15px] bg-beauty-primary px-5 py-3 font-semibold text-white shadow-beauty-soft transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-beauty-ring focus:ring-offset-2 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold transition hover:border-beauty-primary focus:outline-none focus:ring-2 focus:ring-beauty-ring disabled:cursor-not-allowed disabled:opacity-60";

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const introSlides = [
  {
    eyebrow: "Agenda sempre con te",
    title: "Il tuo lavoro, senza caos",
    text: "Agenda, clienti e trattamenti sempre con te, ovunque lavori."
  },
  {
    eyebrow: "Scheda cliente completa",
    title: "Ogni cliente, ricordata davvero",
    text: "Scheda, allergie, preferenze, pacchetti e richiami: tutto in un unico posto."
  },
  {
    eyebrow: "Desktop + PWA team",
    title: "Un’app per te, una per il tuo team",
    text: "Se lavori da sola hai tutto sul telefono. Se hai un centro, il desktop organizza e ogni dipendente vede solo i suoi appuntamenti."
  }
] as const;

function IntroVisual({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="relative mx-auto w-full max-w-[300px] rounded-[38px] border-[7px] border-[#173f35] bg-white p-4 shadow-[0_24px_55px_rgba(23,63,53,0.20)]" aria-hidden="true">
        <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-[#173f35]/15" />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#b4862d]">Oggi</p>
            <p className="mt-1 text-xl font-bold text-[#173f35]">La tua agenda</p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#173f35] text-lg text-[#f4d58a]">✦</span>
        </div>
        <div className="mt-5 space-y-3">
          {[
            ["09:30", "Pulizia viso", "Giulia"],
            ["11:00", "Ceretta completa", "Chiara"],
            ["16:00", "Semipermanente", "Alessia"]
          ].map(([time, service, client], index) => (
            <div key={time} className={`flex gap-3 rounded-2xl p-3 ${index === 2 ? "bg-[#173f35] text-white" : "bg-[#fff8ec] text-[#173f35]"}`}>
              <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${index === 2 ? "bg-[#f4d58a]" : "bg-[#c49a3a]"}`} />
              <div className="min-w-0">
                <p className="text-sm font-bold">{time} · {service}</p>
                <p className={`text-xs ${index === 2 ? "text-white/75" : "text-[#173f35]/65"}`}>{client}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-full bg-[#f4d58a] px-4 py-2 text-center text-sm font-bold text-[#173f35]">Tutto sotto controllo</div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="relative mx-auto w-full max-w-[340px] rounded-[32px] border border-[#e8d9bd] bg-white p-5 shadow-[0_24px_55px_rgba(23,63,53,0.16)]" aria-hidden="true">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#173f35] text-xl font-bold text-[#f4d58a]">AM</span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#b4862d]">Scheda cliente</p>
            <p className="mt-1 text-2xl font-bold text-[#173f35]">Alessia M.</p>
            <p className="text-sm text-[#173f35]/65">Ultimo trattamento 3 settimane fa</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {["Allergie dichiarate", "Colori latte", "Forma mandorla"].map((item) => (
            <span key={item} className="rounded-full bg-[#fff8ec] px-3 py-1.5 text-xs font-bold text-[#173f35] ring-1 ring-[#e8d9bd]">{item}</span>
          ))}
        </div>
        <div className="mt-5 rounded-3xl bg-[#173f35] p-4 text-white">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-sm text-white/70">Pacchetto semipermanente</p>
              <p className="mt-1 text-xl font-bold">3 sedute residue</p>
            </div>
            <span className="text-2xl text-[#f4d58a]">✦</span>
          </div>
          <div className="mt-4 flex gap-2">
            {[0, 1, 2, 3].map((item) => (
              <span key={item} className={`h-2 flex-1 rounded-full ${item < 3 ? "bg-[#f4d58a]" : "bg-white/25"}`} />
            ))}
          </div>
          <p className="mt-3 text-xs text-white/70">Richiamo suggerito tra 21 giorni</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-[390px] pb-12 pt-2" aria-hidden="true">
      <div className="rounded-[28px] border-[6px] border-[#173f35] bg-white p-4 shadow-[0_24px_55px_rgba(23,63,53,0.18)]">
        <div className="flex items-center justify-between border-b border-[#e8d9bd] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#b4862d]">Reception · desktop</p>
            <p className="mt-1 font-bold text-[#173f35]">Agenda del centro</p>
          </div>
          <span className="rounded-full bg-[#fff8ec] px-3 py-1 text-xs font-bold text-[#173f35]">Oggi</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-[#173f35]">
          {["Cabina 1", "Cabina 2", "Cabina 4"].map((room, index) => (
            <div key={room} className="rounded-2xl bg-[#fff8ec] p-2">
              <p>{room}</p>
              <div className={`mt-2 whitespace-pre-line rounded-xl px-1 py-3 ${index === 2 ? "bg-[#173f35] text-white" : "bg-white"}`}>
                {index === 2 ? "16:00\nUnghie" : index === 0 ? "15:30\nViso" : "16:30\nCeretta"}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute -bottom-1 right-0 w-[72%] rounded-[24px] bg-[#173f35] p-4 text-white shadow-[0_18px_40px_rgba(23,63,53,0.32)] ring-4 ring-[#fff8ec]">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#f4d58a]">Beauty&Souls · 15:55</p>
        <p className="mt-1 font-bold">Tra 5 minuti: unghie</p>
        <p className="text-sm text-white/75">Alessia · 16:00 · Cabina 4</p>
      </div>
    </div>
  );
}

export function DemoIntro({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const slide = introSlides[clampDemoIntroStep(step)];

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  function goTo(nextStep: number) {
    setStep(clampDemoIntroStep(nextStep));
  }

  function continueIntro() {
    if (step >= DEMO_INTRO_SLIDE_COUNT - 1) {
      onComplete();
      return;
    }
    goTo(step + 1);
  }

  return (
    <section
      className="relative mt-6 overflow-hidden rounded-[36px] border border-[#e8d9bd] bg-[#fff8ec] px-5 py-6 text-[#173f35] shadow-[0_24px_70px_rgba(23,63,53,0.14)] motion-reduce:transition-none sm:px-8 sm:py-8"
      aria-labelledby="demo-intro-title"
      aria-roledescription="Introduzione Beauty&Souls"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") continueIntro();
        if (event.key === "ArrowLeft") goTo(step - 1);
      }}
      onTouchStart={(event) => setTouchStartX(event.touches[0]?.clientX ?? null)}
      onTouchEnd={(event) => {
        const endX = event.changedTouches[0]?.clientX;
        if (touchStartX === null || endX === undefined) return;
        const delta = endX - touchStartX;
        if (delta <= -48) continueIntro();
        if (delta >= 48) goTo(step - 1);
        setTouchStartX(null);
      }}
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#f4d58a]/35 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-28 -left-24 h-64 w-64 rounded-full bg-[#173f35]/10 blur-3xl" aria-hidden="true" />

      <div className="relative flex items-center justify-between gap-4">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#173f35]">
          Nova<span className="text-[#b4862d]">Beauty</span>
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 font-bold text-[#173f35] underline decoration-[#c49a3a] decoration-2 underline-offset-4 transition hover:bg-white/70 focus:outline-none focus:ring-2 focus:ring-[#c49a3a] focus:ring-offset-2 focus:ring-offset-[#fff8ec] motion-reduce:transition-none"
          onClick={onComplete}
        >
          Salta
        </button>
      </div>

      <div key={step} className="relative mt-6 grid items-center gap-8 motion-safe:animate-fade-up lg:grid-cols-[1fr_0.9fr]">
        <div className="order-2 text-center lg:order-1 lg:text-left">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#b4862d]">{slide.eyebrow}</p>
          <h2
            id="demo-intro-title"
            ref={headingRef}
            tabIndex={-1}
            className="mx-auto mt-3 max-w-xl text-4xl font-bold leading-[1.05] tracking-tight outline-none sm:text-5xl lg:mx-0"
          >
            {slide.title}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-[#173f35]/75 lg:mx-0">{slide.text}</p>
          <p className="mt-4 text-sm font-medium text-[#173f35]/60" role="status">
            Schermata {step + 1} di {DEMO_INTRO_SLIDE_COUNT}
          </p>
        </div>
        <div className="order-1 lg:order-2">
          <IntroVisual step={step} />
        </div>
      </div>

      <div className="relative mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-center gap-2" role="group" aria-label="Vai a una schermata dell’introduzione">
          {introSlides.map((item, index) => (
            <button
              key={item.title}
              type="button"
              className={`min-h-11 rounded-full px-2 focus:outline-none focus:ring-2 focus:ring-[#c49a3a] focus:ring-offset-2 focus:ring-offset-[#fff8ec] ${index === step ? "w-12" : "w-8"}`}
              aria-label={`Schermata ${index + 1}: ${item.title}`}
              aria-current={index === step ? "step" : undefined}
              onClick={() => goTo(index)}
            >
              <span className={`block h-2.5 rounded-full transition-all motion-reduce:transition-none ${index === step ? "bg-[#173f35]" : "bg-[#173f35]/25"}`} />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <button
            type="button"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#173f35]/25 bg-white/70 px-5 py-3 font-bold text-[#173f35] transition hover:border-[#173f35] focus:outline-none focus:ring-2 focus:ring-[#c49a3a] focus:ring-offset-2 focus:ring-offset-[#fff8ec] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
            disabled={step === 0}
            onClick={() => goTo(step - 1)}
          >
            Indietro
          </button>
          <button
            type="button"
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-[#173f35] px-7 py-3 font-bold text-white shadow-[0_14px_30px_rgba(23,63,53,0.25)] transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-[#c49a3a] focus:ring-offset-2 focus:ring-offset-[#fff8ec] active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none sm:flex-none"
            onClick={continueIntro}
          >
            {step === DEMO_INTRO_SLIDE_COUNT - 1 ? "Scegli come lavori" : "Continua"}
          </button>
        </div>
      </div>
    </section>
  );
}

export function DemoRoleWizard({
  currentRole,
  onChoose,
  onClose
}: {
  currentRole: DemoRole | null;
  onChoose: (role: DemoRole) => void;
  onClose?: () => void;
}) {
  const [ownerDetailsOpen, setOwnerDetailsOpen] = useState(currentRole === "owner");
  const [inviteCopied, setInviteCopied] = useState(false);

  async function copyInvite() {
    const text = "Invito demo Beauty&Souls per una dipendente · codice DEMO-DIPENDENTE · link demo non attivo";
    try {
      await navigator.clipboard.writeText(text);
      setInviteCopied(true);
    } catch {
      setInviteCopied(false);
    }
  }

  return (
    <section className={`${cardClass} mt-6`} aria-labelledby="role-wizard-title">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-beauty-primary">
        Beauty&Souls · prototipo locale
      </p>
      <h2 id="role-wizard-title" className="mt-2 text-2xl font-bold sm:text-3xl">
        Come lavori?
      </h2>
      <p className="mt-2 max-w-3xl text-beauty-muted">
        Puoi cambiare in qualsiasi momento, senza perdere i dati demo salvati su questo dispositivo.
        Sincronizzazione desktop/PWA, inviti reali e notifiche push non sono ancora attivi.
      </p>

      {currentRole && onClose ? (
        <button type="button" className={`${secondaryButton} mt-4`} onClick={onClose}>
          Mantieni il ruolo attuale
        </button>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-3" role="group" aria-label="Scegli il ruolo demo">
        <article className="flex flex-col rounded-beauty border border-beauty-border bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">PWA completa</p>
          <h3 className="mt-2 text-xl font-bold">Lavoro da sola</h3>
          <p className="mt-2 flex-1 text-beauty-muted">
            Agenda, clienti, pacchetti, richiami, magazzino e statistiche sul telefono. Ideale se ricevi a casa/studio
            o lavori a domicilio.
          </p>
          <button type="button" className={`${primaryButton} mt-5`} onClick={() => onChoose("independent")}>
            Lavoro da sola
          </button>
        </article>

        <article className="flex flex-col rounded-beauty border-2 border-beauty-primary bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">Desktop + squadra</p>
          <h3 className="mt-2 text-xl font-bold">Ho un centro estetico</h3>
          <p className="mt-2 flex-1 text-beauty-muted">
            Gestionale completo sul PC del centro e PWA personale per ogni dipendente, con cabine, operatrici e
            notifiche prima degli appuntamenti.
          </p>
          <button
            type="button"
            className={`${primaryButton} mt-5`}
            aria-expanded={ownerDetailsOpen}
            onClick={() => setOwnerDetailsOpen((open) => !open)}
          >
            {ownerDetailsOpen ? "Nascondi dettagli desktop" : "Ho un centro estetico"}
          </button>
        </article>

        <article className="flex flex-col rounded-beauty border border-beauty-border bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">PWA companion</p>
          <h3 className="mt-2 text-xl font-bold">Lavoro in un centro</h3>
          <p className="mt-2 flex-1 text-beauty-muted">
            Vedi solo i tuoi trattamenti di oggi, la cabina e le note utili. Niente incassi o
            statistiche del centro.
          </p>
          <button type="button" className={`${primaryButton} mt-5`} onClick={() => onChoose("employee")}>
            Lavoro in un centro
          </button>
        </article>
      </div>

      {ownerDetailsOpen ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <article className="rounded-beauty bg-beauty-card p-5" aria-labelledby="desktop-demo-title">
            <h3 id="desktop-demo-title" className="text-xl font-bold">Gestionale desktop per il centro</h3>
            <p className="mt-2 text-beauty-muted">
              Sul PC la titolare gestirà agenda di tutte le operatrici, cabine, clienti, pacchetti, magazzino,
              statistiche e permessi. La build Windows è in preparazione e il collegamento desktop/PWA va ancora
              configurato: per questo non c’è un download finto.
            </p>
            <button type="button" className={`${secondaryButton} mt-4`} disabled aria-describedby="desktop-demo-note">
              Scarica per Windows — in preparazione
            </button>
            <p id="desktop-demo-note" className="mt-2 text-sm text-beauty-muted">
              Pulsante dimostrativo disabilitato finché build e sincronizzazione reali non saranno pronte.
            </p>
          </article>

          <article className="rounded-beauty bg-beauty-card p-5" aria-labelledby="invite-demo-title">
            <h3 id="invite-demo-title" className="text-xl font-bold">Invita una dipendente</h3>
            <p className="mt-2 text-beauty-muted">
              Nel prodotto reale la titolare inviterà ogni dipendente con account personale e permessi limitati. Qui il codice
              è solo un esempio locale e non invia nulla.
            </p>
            <div className="mt-4 rounded-beauty border border-dashed border-beauty-border bg-beauty-surface px-4 py-3">
              <p className="text-sm text-beauty-muted">Codice invito demo</p>
              <p className="mt-1 break-all font-mono font-bold">DEMO-DIPENDENTE</p>
              <p className="mt-1 break-all text-sm text-beauty-muted">Link demo non attivo: beautysouls.example/invito/dipendente</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={secondaryButton} onClick={copyInvite}>
                {inviteCopied ? "Invito demo copiato" : "Copia invito demo"}
              </button>
              <button type="button" className={primaryButton} onClick={() => onChoose("owner")}>
                Entra nella demo centro
              </button>
            </div>
          </article>

          <p className="rounded-beauty bg-beauty-mint/10 px-4 py-3 text-sm font-medium lg:col-span-2">
            Flusso previsto: la reception crea l’appuntamento sul desktop; la dipendente lo vede nella sua PWA e riceve
            una notifica 5 minuti prima. In questo prototipo dati e notifica sono simulati localmente.
          </p>
        </div>
      ) : null}
    </section>
  );
}

export function DemoEmployeeView({
  state,
  onChange,
  onOpenWizard,
  usingFallback,
  announce,
  fail
}: {
  state: DemoState;
  onChange: (state: DemoState) => void;
  onOpenWizard: () => void;
  usingFallback: boolean;
  announce: (text: string) => void;
  fail: (text: string) => void;
}) {
  const [notificationVisible, setNotificationVisible] = useState(false);
  const [issueAppointmentId, setIssueAppointmentId] = useState<string | null>(null);
  const [issueText, setIssueText] = useState("");
  const today = todayIso();
  const appointments = useMemo(
    () => getEmployeeAppointments(state, state.employeeName, today),
    [state, today]
  );
  const nextAppointment = getNextEmployeeAppointment(state, state.employeeName);
  const clientById = new Map(state.clients.map((client) => [client.id, client]));
  const serviceById = new Map(state.services.map((service) => [service.id, service]));

  function runAction(action: () => DemoState, success: string) {
    try {
      onChange(action());
      announce(success);
    } catch (actionError) {
      fail(actionError instanceof Error ? actionError.message : "Azione non riuscita.");
    }
  }

  function appointmentDetails(appointment: DemoAppointment, highlighted = false) {
    const client = clientById.get(appointment.clientId);
    const service = serviceById.get(appointment.serviceId);
    if (!client || !service) return null;
    const treatmentPackage = appointment.packageId
      ? state.packages.find((item) => item.id === appointment.packageId)
      : null;
    const notification = employeeNotificationPreview(appointment);
    const end = appointmentEndTime(appointment.time, service.durationMinutes);
    const open = appointment.status === "Prenotato" || appointment.status === "Confermato";
    const countdown =
      notification.minutesUntilStart > 0
        ? `Tra ${notification.minutesUntilStart} minuti`
        : notification.minutesUntilStart === 0
          ? "È l’ora di iniziare"
          : `Inizio previsto ${Math.abs(notification.minutesUntilStart)} minuti fa`;

    return (
      <article
        key={appointment.id}
        className={`${cardClass} ${highlighted ? "border-2 border-beauty-primary" : ""}`}
        aria-label={`${service.name} con ${client.name} alle ${appointment.time}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-beauty-primary">
              {highlighted ? "Prossimo appuntamento" : appointment.time}
            </p>
            <h3 className="mt-1 text-2xl font-bold">
              {appointment.time} · {service.name}
            </h3>
            <p className="mt-1 font-semibold">{client.name}</p>
            <p className="mt-1 text-beauty-muted">
              {appointment.room || "Cabina da assegnare"} · {service.durationMinutes} minuti
              {end ? ` · fino alle ${end}` : ""}
            </p>
          </div>
          <span className="rounded-full bg-beauty-secondary px-3 py-1 text-sm font-semibold">
            {appointment.startedAt && open ? "In corso" : appointment.status}
          </span>
        </div>

        {highlighted ? <p className="mt-4 text-lg font-bold" role="status">{countdown}</p> : null}
        {appointment.notes ? <p className="mt-3 rounded-beauty bg-beauty-card px-4 py-3">{appointment.notes}</p> : null}
        {client.allergies || client.contraindications || client.preferences ? (
          <div className="mt-3 rounded-beauty bg-beauty-danger/10 px-4 py-3 text-sm">
            <p className="font-bold">Note utili prima del trattamento</p>
            {[client.allergies, client.contraindications, client.preferences].filter(Boolean).map((note) => (
              <p key={note} className="mt-1">{note}</p>
            ))}
          </div>
        ) : null}
        {treatmentPackage ? (
          <p className="mt-3 rounded-beauty bg-beauty-card px-4 py-3 font-medium">
            {treatmentPackage.name}: {packageRemainingSessions(treatmentPackage)} sedute residue
            {appointment.packageSessionDeductedAt ? " · seduta già scalata" : ""}
          </p>
        ) : null}
        {appointment.issueNote ? (
          <p className="mt-3 rounded-beauty bg-beauty-danger/10 px-4 py-3 font-medium" role="status">
            Segnalazione registrata localmente: {appointment.issueNote}
          </p>
        ) : null}

        {open ? (
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              className={primaryButton}
              disabled={Boolean(appointment.startedAt)}
              onClick={() =>
                runAction(
                  () => startDemoAppointment(state, appointment.id),
                  `Trattamento iniziato: ${service.name} con ${client.name}, ${appointment.room}.`
                )
              }
            >
              {appointment.startedAt ? "Trattamento iniziato" : "Inizia trattamento"}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                runAction(
                  () => completeDemoAppointment(state, appointment.id),
                  `Trattamento completato. Seduta e prodotti collegati scalati una sola volta nella demo locale.`
                )
              }
            >
              Completa
            </button>
            <button
              type="button"
              className={secondaryButton}
              aria-expanded={issueAppointmentId === appointment.id}
              onClick={() => {
                setIssueAppointmentId(issueAppointmentId === appointment.id ? null : appointment.id);
                setIssueText("");
              }}
            >
              Segnala problema / ritardo
            </button>
          </div>
        ) : null}

        {issueAppointmentId === appointment.id && open ? (
          <form
            className="mt-4 grid gap-3 rounded-beauty bg-beauty-card p-4"
            onSubmit={(event) => {
              event.preventDefault();
              runAction(
                () => reportDemoAppointmentIssue(state, appointment.id, issueText),
                "Segnalazione salvata nella demo locale. Nel prodotto reale avviserà la reception."
              );
              setIssueAppointmentId(null);
              setIssueText("");
            }}
          >
            <label className="block space-y-2 text-sm font-semibold">
              <span>Cosa sta succedendo?</span>
              <input
                className="min-h-12 w-full rounded-[14px] border border-beauty-border bg-beauty-surface px-4 py-3 text-base outline-none focus:border-beauty-primary focus:ring-2 focus:ring-beauty-ring/50"
                value={issueText}
                onChange={(event) => setIssueText(event.target.value)}
                placeholder="Es. Cliente in ritardo di 10 minuti"
                required
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primaryButton}>Salva segnalazione demo</button>
              <button type="button" className={secondaryButton} onClick={() => setIssueText("Cliente in ritardo di 10 minuti")}>
                Ritardo 10 minuti
              </button>
            </div>
          </form>
        ) : null}
      </article>
    );
  }

  const nextClient = nextAppointment ? clientById.get(nextAppointment.clientId) : null;
  const nextService = nextAppointment ? serviceById.get(nextAppointment.serviceId) : null;
  const nextNotification = nextAppointment ? employeeNotificationPreview(nextAppointment) : null;

  return (
    <section className="mt-6 space-y-5" aria-labelledby="employee-title">
      <div className={`${cardClass} border-beauty-primary/40`}>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-beauty-primary">PWA dipendente · prototipo</p>
        <h2 id="employee-title" className="mt-2 text-3xl font-bold">Ciao {state.employeeName} 👋</h2>
        <p className="mt-2 text-beauty-muted">
          Qui vedi solo i tuoi appuntamenti di oggi, cabina, trattamento e note utili. Non sono mostrati incassi,
          statistiche del centro, magazzino completo o clienti di altre operatrici.
        </p>
        {usingFallback ? (
          <p className="mt-3 rounded-beauty bg-beauty-card px-4 py-3 text-sm font-medium" role="note">
            Nei tuoi dati demo salvati non c’era una giornata dipendente completa: sto usando dati dimostrativi dedicati,
            senza modificare la tua agenda esistente.
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={onOpenWizard}>
            Intro / cambia ruolo
          </button>
          {nextAppointment && nextNotification ? (
            <button
              type="button"
              className={secondaryButton}
              aria-expanded={notificationVisible}
              onClick={() => setNotificationVisible((visible) => !visible)}
            >
              Simula notifica {nextNotification.notifyTime}
            </button>
          ) : null}
        </div>
      </div>

      {notificationVisible && nextAppointment && nextClient && nextService && nextNotification ? (
        <div className="mx-auto max-w-md rounded-[28px] border border-beauty-border bg-beauty-text p-3 text-white shadow-beauty-soft" role="status" aria-label="Simulazione notifica demo">
          <div className="rounded-[22px] bg-white/15 p-4 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-[0.14em]">Beauty&Souls · demo · {nextNotification.notifyTime}</p>
            <p className="mt-2 font-bold">Tra 5 minuti: {nextService.name}</p>
            <p className="mt-1 text-sm text-white/85">
              {nextClient.name} · {nextAppointment.time} · {nextAppointment.room || "Cabina da assegnare"}
            </p>
            <p className="mt-2 text-xs text-white/70">Simulazione locale: nessuna notifica reale è stata inviata.</p>
          </div>
        </div>
      ) : null}

      {nextAppointment ? appointmentDetails(nextAppointment, true) : (
        <div className={cardClass}>
          <h3 className="text-xl font-bold">Nessun appuntamento aperto oggi</h3>
          <p className="mt-2 text-beauty-muted">La tua timeline demo è libera o tutti i trattamenti sono conclusi.</p>
        </div>
      )}

      <div>
        <h3 className="text-2xl font-bold">La tua giornata</h3>
        <p className="mt-1 text-beauty-muted">{appointments.length} appuntamenti assegnati a {state.employeeName} oggi.</p>
        <div className="mt-4 grid gap-4">
          {appointments
            .filter((appointment) => appointment.id !== nextAppointment?.id)
            .map((appointment) => appointmentDetails(appointment))}
          {appointments.length <= 1 ? (
            <p className="rounded-beauty border border-dashed border-beauty-border bg-beauty-card px-5 py-6 text-center text-beauty-muted">
              Nessun altro appuntamento nella timeline demo.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
