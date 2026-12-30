"use client";

import { AlertTriangle, CalendarCheck2, Clock, MapPin, Play, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import {
  employeeAction,
  fetchEmployeeAgenda,
  type EmployeeAppointment
} from "@/lib/team/team-client";
import { canEmployeeAct, teamRoleLabels, type MembershipRecord } from "@/lib/team/team-membership";
import { localDateKey } from "@/lib/utils/local-date";

function formatDay(dateKey: string) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date(`${dateKey}T12:00:00`));
}

export function EmployeeView({ membership }: { membership: MembershipRecord }) {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<EmployeeAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [reportDelay, setReportDelay] = useState("10");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchEmployeeAgenda(user, membership.ownerUid, membership.operatorId);
      setAppointments(data.appointments);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Agenda non disponibile.");
    } finally {
      setLoading(false);
    }
  }, [membership.operatorId, membership.ownerUid, user]);

  useEffect(() => {
    void load();
  }, [load]);

  const todayKey = localDateKey(new Date());
  const today = useMemo(
    () => appointments.filter((appointment) => appointment.dateKey === todayKey),
    [appointments, todayKey]
  );
  const upcoming = useMemo(
    () => appointments.filter((appointment) => appointment.dateKey > todayKey),
    [appointments, todayKey]
  );
  const canAct = canEmployeeAct(membership.role);

  async function act(
    appointment: EmployeeAppointment,
    action: "start" | "complete" | "report"
  ) {
    if (!user) return;
    setBusyId(appointment.id);
    setError("");
    setSuccess("");
    try {
      const result = await employeeAction(user, {
        ownerUid: membership.ownerUid,
        operatorId: membership.operatorId,
        appointmentId: appointment.id,
        action,
        note: action === "report" ? reportNote : undefined,
        delayMinutes: action === "report" ? Number(reportDelay || 0) : undefined
      });
      setSuccess(
        action === "start"
          ? "Trattamento iniziato. Buon lavoro!"
          : action === "report"
            ? "Segnalazione inviata alla titolare."
            : result.alreadyCompleted
              ? "Già completato: nessuna seduta scalata due volte."
              : `Trattamento completato.${result.packageRemainingAfter != null ? ` Sedute pacchetto residue: ${result.packageRemainingAfter}.` : ""}`
      );
      setReportFor(null);
      setReportNote("");
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Azione non riuscita.");
    } finally {
      setBusyId(null);
    }
  }

  function renderAppointment(appointment: EmployeeAppointment, highlight: boolean) {
    const closed = appointment.status === "Completato" || appointment.status === "Annullato";
    return (
      <article
        key={appointment.id}
        className={`rounded-[28px] border p-5 shadow-beauty-soft ${
          highlight
            ? "border-beauty-primary/50 bg-beauty-primary/10"
            : "border-beauty-border/70 bg-beauty-elevated/90"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-beauty-primary">
              {appointment.startTime}–{appointment.endTime} · {appointment.durationMinutes} min
            </p>
            <h3 className="mt-1 break-words text-[22px] font-black leading-tight text-beauty-text">
              {appointment.serviceName}
            </h3>
            <p className="mt-1 text-[16px] font-semibold text-beauty-text">{appointment.clientName}</p>
          </div>
          <span className="shrink-0 rounded-full bg-beauty-card px-3 py-1 text-[12px] font-bold text-beauty-muted">
            {appointment.startedAt && !closed ? "In corso" : appointment.status}
          </span>
        </div>
        <div className="mt-3 space-y-1 text-[14px] leading-5 text-beauty-muted">
          {appointment.room ? (
            <p className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0" aria-hidden="true" /> {appointment.room}
            </p>
          ) : null}
          {appointment.address ? (
            <p className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0" aria-hidden="true" /> Domicilio: {appointment.address}
            </p>
          ) : null}
          {appointment.packageName ? (
            <p>
              {appointment.packageName}
              {appointment.packageRemaining != null
                ? ` · ${appointment.packageRemaining} sedute residue`
                : ""}
            </p>
          ) : null}
          {appointment.notes ? <p>Note: {appointment.notes}</p> : null}
          {appointment.allergies ? (
            <p className="flex items-start gap-2 font-semibold text-beauty-danger">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Allergie dichiarate: {appointment.allergies}
            </p>
          ) : null}
          {appointment.contraindications ? (
            <p className="font-semibold text-beauty-danger">
              Controindicazioni dichiarate: {appointment.contraindications}
            </p>
          ) : null}
          {appointment.preferences ? <p>Preferenze: {appointment.preferences}</p> : null}
          {appointment.issueNote ? (
            <p className="font-semibold text-beauty-primary">
              Segnalazione inviata: {appointment.issueNote}
              {appointment.issueDelayMinutes ? ` (ritardo ${appointment.issueDelayMinutes} min)` : ""}
            </p>
          ) : null}
        </div>

        {canAct && !closed ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {!appointment.startedAt ? (
              <PrimaryButton
                type="button"
                disabled={busyId === appointment.id}
                onClick={() => void act(appointment, "start")}
              >
                <Play className="size-5" aria-hidden="true" /> Inizia trattamento
              </PrimaryButton>
            ) : null}
            <PrimaryButton
              type="button"
              disabled={busyId === appointment.id}
              onClick={() => void act(appointment, "complete")}
            >
              <CalendarCheck2 className="size-5" aria-hidden="true" /> Completa
            </PrimaryButton>
            <SecondaryButton
              type="button"
              disabled={busyId === appointment.id}
              onClick={() => setReportFor(reportFor === appointment.id ? null : appointment.id)}
            >
              <TriangleAlert className="size-5" aria-hidden="true" /> Segnala problema / ritardo
            </SecondaryButton>
          </div>
        ) : null}
        {!canAct ? (
          <p className="mt-3 text-[13px] text-beauty-muted">
            Ruolo sola lettura: puoi guardare l&apos;agenda, le azioni le fa la titolare.
          </p>
        ) : null}

        {reportFor === appointment.id ? (
          <div className="mt-4 space-y-3 rounded-[20px] border border-beauty-border/70 bg-beauty-card/70 p-4">
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Cosa sta succedendo?</span>
              <textarea
                className="min-h-24 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 py-3 text-beauty-text outline-none"
                value={reportNote}
                onChange={(event) => setReportNote(event.target.value)}
                placeholder="Es. Cliente in ritardo, cabina occupata..."
              />
            </label>
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Ritardo stimato (minuti)</span>
              <input
                type="number"
                min={0}
                max={240}
                step={5}
                className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none"
                value={reportDelay}
                onChange={(event) => setReportDelay(event.target.value)}
              />
            </label>
            <PrimaryButton
              type="button"
              disabled={busyId === appointment.id || !reportNote.trim()}
              onClick={() => void act(appointment, "report")}
            >
              Invia alla titolare
            </PrimaryButton>
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <section aria-label="Vista dipendente" className="space-y-5">
      <header>
        <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-beauty-primary">
          Vista dipendente · {teamRoleLabels[membership.role]}
        </p>
        <h1 className="mt-2 break-words text-[34px] font-black leading-[1.05] text-beauty-text">
          Ciao {membership.displayName || "operatrice"}
        </h1>
        <p className="mt-2 text-[16px] leading-6 text-beauty-muted">
          {membership.businessName || "Il tuo centro"} · solo i tuoi appuntamenti, oggi e prossimi
          giorni.
        </p>
      </header>

      {error ? <ErrorMessage message={error} /> : null}
      {success ? <SuccessMessage message={success} /> : null}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-[20px] font-black text-beauty-text">
              <Clock className="size-5 text-beauty-primary" aria-hidden="true" /> Oggi ·{" "}
              {formatDay(todayKey)}
            </h2>
            {today.length === 0 ? (
              <p className="rounded-[24px] border border-dashed border-beauty-border bg-beauty-elevated/70 p-5 text-[15px] text-beauty-muted">
                Nessun appuntamento assegnato a te oggi. Quando la titolare te ne assegna uno, lo
                trovi qui con cabina e trattamento.
              </p>
            ) : (
              today.map((appointment, index) => renderAppointment(appointment, index === 0))
            )}
          </div>
          {upcoming.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-[20px] font-black text-beauty-text">Prossimi appuntamenti</h2>
              {upcoming.map((appointment) => (
                <div key={appointment.id} className="space-y-2">
                  <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-beauty-muted">
                    {formatDay(appointment.dateKey)}
                  </p>
                  {renderAppointment(appointment, false)}
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
