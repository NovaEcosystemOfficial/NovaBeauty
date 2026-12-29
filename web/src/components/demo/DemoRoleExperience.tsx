"use client";

import { useMemo, useState } from "react";
import {
  completeDemoAppointment,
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

export function DemoRoleWizard({
  currentRole,
  onChoose
}: {
  currentRole: DemoRole | null;
  onChoose: (role: DemoRole) => void;
}) {
  const [ownerDetailsOpen, setOwnerDetailsOpen] = useState(currentRole === "owner");
  const [inviteCopied, setInviteCopied] = useState(false);

  async function copyInvite() {
    const text = "Invito demo NovaBeauty per una dipendente · codice DEMO-DIPENDENTE · link demo non attivo";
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
        Wizard NovaBeauty · prototipo locale
      </p>
      <h2 id="role-wizard-title" className="mt-2 text-2xl font-bold sm:text-3xl">
        Come vuoi provare NovaBeauty?
      </h2>
      <p className="mt-2 max-w-3xl text-beauty-muted">
        Scegli il tuo ruolo. Puoi cambiarlo quando vuoi senza perdere i dati demo salvati su questo dispositivo.
        Sincronizzazione desktop/PWA, inviti reali e notifiche push non sono ancora attivi.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-3" role="group" aria-label="Scegli il ruolo demo">
        <article className="flex flex-col rounded-beauty border border-beauty-border bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">PWA completa</p>
          <h3 className="mt-2 text-xl font-bold">Estetista indipendente</h3>
          <p className="mt-2 flex-1 text-beauty-muted">
            Agenda, clienti, pacchetti, richiami, magazzino e statistiche sul telefono. Ideale se ricevi a casa/studio
            o lavori a domicilio.
          </p>
          <button type="button" className={`${primaryButton} mt-5`} onClick={() => onChoose("independent")}>
            Entra come estetista
          </button>
        </article>

        <article className="flex flex-col rounded-beauty border-2 border-beauty-primary bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">Desktop + squadra</p>
          <h3 className="mt-2 text-xl font-bold">Titolare centro estetico</h3>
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
            {ownerDetailsOpen ? "Nascondi dettagli desktop" : "Vedi desktop e inviti"}
          </button>
        </article>

        <article className="flex flex-col rounded-beauty border border-beauty-border bg-beauty-card p-5">
          <p className="text-sm font-semibold text-beauty-primary">PWA companion</p>
          <h3 className="mt-2 text-xl font-bold">Dipendente / operatrice</h3>
          <p className="mt-2 flex-1 text-beauty-muted">
            Entra come dipendente e vedi solo i tuoi trattamenti di oggi, la cabina e le note utili. Niente incassi o
            statistiche del centro.
          </p>
          <button type="button" className={`${primaryButton} mt-5`} onClick={() => onChoose("employee")}>
            Entra come dipendente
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
              <p className="mt-1 break-all font-mono font-bold">DEMO-FRANCESCA-16</p>
              <p className="mt-1 break-all text-sm text-beauty-muted">Link demo non attivo: novabeauty.example/invito/francesca</p>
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
            Cambia ruolo / apri wizard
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
            <p className="text-xs font-semibold uppercase tracking-[0.14em]">NovaBeauty · demo · {nextNotification.notifyTime}</p>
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
