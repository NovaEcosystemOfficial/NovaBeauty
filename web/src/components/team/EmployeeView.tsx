"use client";

import { AlertTriangle, Bell, Building2, CalendarCheck2, Clock, MapPin, Play, RefreshCw, TriangleAlert, UserRound } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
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
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { profilePath } from "@/lib/firebase/paths";
import {
  EMPLOYEE_POLL_INTERVAL_MS,
  EMPLOYEE_TAB_CHANGE_EVENT,
  capitalizeDisplayName,
  dedupeAppointments,
  findNewAppointmentIds,
  parseEmployeeTab,
  shouldPollEmployeeAgenda,
  type EmployeeTab
} from "@/lib/team/employee-view";
import { localDateKey } from "@/lib/utils/local-date";
import type { ProfileDocument } from "@/types/firestore";

function formatDay(dateKey: string) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(new Date(`${dateKey}T12:00:00`));
}

export function EmployeeView({ membership }: { membership: MembershipRecord }) {
  const { user } = useAuth();
  const router = useRouter();
  const [appointments, setAppointments] = useState<EmployeeAppointment[]>([]);
  const [tab, setTab] = useState<EmployeeTab>("oggi");
  const [profile, setProfile] = useState<Partial<ProfileDocument> | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [newAppointmentCount, setNewAppointmentCount] = useState(0);
  const appointmentsRef = useRef<EmployeeAppointment[]>([]);
  const loadingRef = useRef(false);
  const firstLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [reportDelay, setReportDelay] = useState("10");

  const load = useCallback(async (silent = false) => {
    if (!user || loadingRef.current) return;
    loadingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const data = await fetchEmployeeAgenda(user, membership.ownerUid, membership.operatorId);
      const next = dedupeAppointments(data.appointments);
      const newIds = firstLoadRef.current
        ? []
        : findNewAppointmentIds(appointmentsRef.current, next);
      appointmentsRef.current = next;
      setAppointments(next);
      setLastUpdatedAt(new Date());
      setError("");
      if (newIds.length > 0) setNewAppointmentCount((count) => count + newIds.length);
      firstLoadRef.current = false;
    } catch (loadError) {
      if (!silent || appointmentsRef.current.length === 0) {
        setError(loadError instanceof Error ? loadError.message : "Agenda non disponibile.");
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [membership.operatorId, membership.ownerUid, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (
        shouldPollEmployeeAgenda({
          visibilityState: document.visibilityState,
          online: navigator.onLine
        })
      ) {
        void load(true);
      }
    };
    const interval = window.setInterval(refreshIfVisible, EMPLOYEE_POLL_INTERVAL_MS);
    window.addEventListener("focus", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  useEffect(() => {
    const syncTab = () => setTab(parseEmployeeTab(window.location.hash));
    const syncSelectedTab = (event: Event) => {
      const selectedTab = (event as CustomEvent<EmployeeTab>).detail;
      if (selectedTab) setTab(selectedTab);
      else syncTab();
    };
    syncTab();
    window.addEventListener("hashchange", syncTab);
    window.addEventListener("popstate", syncTab);
    window.addEventListener(EMPLOYEE_TAB_CHANGE_EVENT, syncSelectedTab);
    return () => {
      window.removeEventListener("hashchange", syncTab);
      window.removeEventListener("popstate", syncTab);
      window.removeEventListener(EMPLOYEE_TAB_CHANGE_EVENT, syncSelectedTab);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, profilePath(user.uid)), (snapshot) => {
      setProfile(snapshot.exists() ? (snapshot.data() as Partial<ProfileDocument>) : null);
    });
  }, [user]);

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
  const displayName = capitalizeDisplayName(membership.displayName);
  const hasOwnBusiness = Boolean(profile?.onboardingCompleted && profile?.businessName);
  const switchToOwn = () => {
    if (!user) return;
    window.localStorage.setItem(`beautysouls-phone-view-${user.uid}`, "own");
    window.dispatchEvent(new Event("beautysouls-phone-view-change"));
    router.push(`${routes.dashboard}?vista=indipendente`);
  };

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
      await load(true);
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

  const updatedLabel = lastUpdatedAt
    ? new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(lastUpdatedAt)
    : null;

  return (
    <section aria-label="Vista dipendente" className="space-y-5">
      {tab !== "profilo" ? (
        <header>
          <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-beauty-primary">
            Vista dipendente · {teamRoleLabels[membership.role]}
          </p>
          <h1 className="mt-2 break-words text-[34px] font-black leading-[1.05] text-beauty-text">
            Ciao {displayName}
          </h1>
          <p className="mt-2 text-[16px] leading-6 text-beauty-muted">
            {membership.businessName || "Il tuo centro"} · solo i tuoi appuntamenti assegnati.
          </p>
          <p className="mt-3 flex items-center gap-2 text-[13px] font-semibold text-beauty-muted" aria-live="polite">
            <RefreshCw className="size-4 text-beauty-primary" aria-hidden="true" />
            {updatedLabel ? `Aggiornato alle ${updatedLabel} · si aggiorna da solo` : "Aggiornamento automatico attivo"}
          </p>
          {newAppointmentCount > 0 ? (
            <button
              type="button"
              onClick={() => setNewAppointmentCount(0)}
              className="mt-3 inline-flex min-h-11 items-center rounded-full bg-beauty-primary px-4 text-[14px] font-black text-white shadow-beauty"
            >
              {newAppointmentCount === 1 ? "Nuovo appuntamento aggiunto" : `${newAppointmentCount} nuovi appuntamenti aggiunti`}
            </button>
          ) : null}
        </header>
      ) : null}

      {error ? <ErrorMessage message={error} /> : null}
      {success ? <SuccessMessage message={success} /> : null}

      {tab === "profilo" ? (
        <div className="space-y-4">
          <header>
            <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-beauty-primary">Profilo dipendente</p>
            <h1 className="mt-2 break-words text-[34px] font-black leading-[1.05] text-beauty-text">{displayName}</h1>
            <p className="mt-2 text-[16px] leading-6 text-beauty-muted">
              {teamRoleLabels[membership.role]} · {membership.businessName || "Il tuo centro"}
            </p>
          </header>

          <section className="space-y-3 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
            <p className="flex items-center gap-2 font-black text-beauty-text">
              <Building2 className="size-5 text-beauty-primary" aria-hidden="true" /> Centro collegato
            </p>
            <p className="text-[15px] leading-6 text-beauty-muted">
              Vedi solo gli appuntamenti assegnati a te, con cliente, trattamento, cabina e note necessarie.
            </p>
            {user?.email ? <p className="break-all text-[14px] text-beauty-muted">Account: {user.email}</p> : null}
          </section>

          <section className="space-y-3 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
            <p className="flex items-center gap-2 font-black text-beauty-text">
              <Bell className="size-5 text-beauty-primary" aria-hidden="true" /> Notifiche
            </p>
            <p className="text-[15px] leading-6 text-beauty-muted">
              L&apos;agenda si aggiorna automaticamente mentre l&apos;app è aperta. Le notifiche push prima degli appuntamenti non sono ancora attive.
            </p>
          </section>

          {hasOwnBusiness ? (
            <section className="space-y-3 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
              <p className="flex items-center gap-2 font-black text-beauty-text">
                <UserRound className="size-5 text-beauty-primary" aria-hidden="true" /> La tua attività
              </p>
              <p className="text-[15px] leading-6 text-beauty-muted">
                Hai anche un&apos;attività tua su questo account: puoi tornarci senza uscire.
              </p>
              <SecondaryButton type="button" onClick={switchToOwn}>
                Vai alla mia attività
              </SecondaryButton>
            </section>
          ) : null}

          <LogoutButton />
        </div>
      ) : loading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : tab === "oggi" ? (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-[20px] font-black text-beauty-text">
            <Clock className="size-5 text-beauty-primary" aria-hidden="true" /> Oggi · {formatDay(todayKey)}
          </h2>
          {today.length === 0 ? (
            <p className="rounded-[24px] border border-dashed border-beauty-border bg-beauty-elevated/70 p-5 text-[15px] leading-6 text-beauty-muted">
              Nessun appuntamento assegnato a te oggi. Quando la titolare te ne assegna uno, compare qui automaticamente, senza ricaricare l&apos;app.
            </p>
          ) : (
            today.map((appointment, index) => renderAppointment(appointment, index === 0))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-[22px] font-black text-beauty-text">I tuoi appuntamenti</h2>
          {today.length === 0 && upcoming.length === 0 ? (
            <p className="rounded-[24px] border border-dashed border-beauty-border bg-beauty-elevated/70 p-5 text-[15px] leading-6 text-beauty-muted">
              Nessun appuntamento assegnato. I nuovi appuntamenti compaiono qui automaticamente.
            </p>
          ) : null}
          {today.length > 0 ? (
            <div className="space-y-3">
              <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-beauty-muted">Oggi · {formatDay(todayKey)}</p>
              {today.map((appointment, index) => renderAppointment(appointment, index === 0))}
            </div>
          ) : null}
          {upcoming.map((appointment) => (
            <div key={appointment.id} className="space-y-2">
              <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-beauty-muted">{formatDay(appointment.dateKey)}</p>
              {renderAppointment(appointment, false)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
