"use client";

import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import {
  Timestamp,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { EmployeeView } from "@/components/team/EmployeeView";
import { PendingInvitesBanner, useTeamMe } from "@/components/team/TeamAccess";
import { ViewSwitcher } from "@/components/team/ViewSwitcher";
import { parsePhoneView, resolvePhoneView, type PhoneView } from "@/lib/team/view-context";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { appointmentsPath, clientsPath, profilePath, servicesPath, treatmentPackagesPath } from "@/lib/firebase/paths";
import { localDateKey } from "@/lib/utils/local-date";
import {
  packageRemainingSessions,
  packageStatus,
  summarizeTreatmentPackages
} from "@/lib/packages/treatment-packages";
import type {
  AppointmentDocument,
  ClientDocument,
  ProfileDocument,
  TreatmentPackageDocument
} from "@/types/firestore";

type DashboardAppointment = AppointmentDocument & { id: string };

type DashboardState = {
  profile: Partial<ProfileDocument> | null;
  clients: ClientDocument[];
  servicesCount: number;
  todayAppointments: DashboardAppointment[];
  upcomingAppointments: DashboardAppointment[];
  packages: (TreatmentPackageDocument & { id: string })[];
};

const initialState: DashboardState = {
  profile: null,
  clients: [],
  servicesCount: 0,
  todayAppointments: [],
  upcomingAppointments: [],
  packages: []
};

const navItems = [
  { label: "Dashboard", href: routes.dashboard, active: true },
  { label: "Agenda", href: routes.appointments, active: false },
  { label: "Clienti", href: routes.clients, active: false },
  { label: "Servizi", href: routes.services, active: false },
  { label: "Pacchetti", href: routes.studioPacchetti, active: false },
  { label: "Magazzino", href: routes.studioMagazzino, active: false },
  { label: "Statistiche", href: routes.statistics, active: false }
];

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfTomorrow() {
  const date = startOfToday();
  date.setDate(date.getDate() + 1);
  return date;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2
  }).format(value);
}

function formatTime(timestamp: Timestamp) {
  return new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(
    timestamp.toDate()
  );
}

function formatDay(timestamp: Timestamp) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(timestamp.toDate());
}

function clientFullName(client: ClientDocument) {
  return `${client.name || ""} ${client.surname || ""}`.trim() || "Cliente";
}

function whatsappRecallUrl(client: ClientDocument, businessName: string) {
  const digits = (client.phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const international = digits.startsWith("39") ? digits : digits.length === 10 ? `39${digits}` : digits;
  const firstName = (client.name || "").trim();
  const text = `Ciao${firstName ? ` ${firstName}` : ""}, sono ${businessName}. È il momento di prenotare il tuo prossimo trattamento: vuoi che fissiamo un appuntamento?`;
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`;
}

function profileSubtitle(profile: Partial<ProfileDocument> | null) {
  const parts: string[] = [];
  if (profile?.aestheticMode === "centro_estetico") parts.push("Centro · companion titolare");
  if (profile?.aestheticMode === "estetista_indipendente") parts.push("Estetista indipendente");
  if (profile?.workLocation === "studio") parts.push("ricevi a casa/studio");
  if (profile?.workLocation === "domicilio") parts.push("vai a domicilio");
  if (profile?.workLocation === "entrambi") parts.push("studio e domicilio");
  if (profile?.openingTime && profile?.closingTime) {
    parts.push(`${profile.openingTime}–${profile.closingTime}`);
  } else if (profile?.openingHours) {
    parts.push(profile.openingHours);
  }
  return parts.join(" · ");
}

export function DashboardHome() {
  const { user } = useAuth();
  const [state, setState] = useState<DashboardState>(initialState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const { team, reloadTeam } = useTeamMe();
  const [context, setContext] = useState<PhoneView | null>(null);
  const selectContext = (view: PhoneView) => {
    setContext(view);
    if (user) window.localStorage.setItem(`beautysouls-phone-view-${user.uid}`, view);
  };
  useEffect(() => {
    if (!user) return;
    const requested = parsePhoneView(new URLSearchParams(window.location.search).get("vista"));
    const stored = parsePhoneView(window.localStorage.getItem(`beautysouls-phone-view-${user.uid}`));
    if (requested) setContext(requested);
    else if (stored) setContext(stored);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setError("");
    const todayStart = Timestamp.fromDate(startOfToday());
    const tomorrowStart = Timestamp.fromDate(startOfTomorrow());
    let pending = 6;
    const done = () => {
      pending -= 1;
      if (pending <= 0) setLoading(false);
    };
    const fail = (label: string) => (snapshotError: unknown) => {
      console.error(`Dashboard ${label} subscription failed`, snapshotError);
      setError("Non siamo riusciti ad aggiornare la dashboard. Riprova tra poco.");
      done();
    };

    const unsubscribers = [
      onSnapshot(
        doc(db, profilePath(user.uid)),
        (snapshot) => {
          setState((current) => ({
            ...current,
            profile: snapshot.exists() ? (snapshot.data() as Partial<ProfileDocument>) : null
          }));
          done();
        },
        fail("profile")
      ),
      onSnapshot(
        query(collection(db, clientsPath(user.uid)), orderBy("name", "asc"), limit(100)),
        (snapshot) => {
          setState((current) => ({
            ...current,
            clients: snapshot.docs.map((clientDoc) => clientDoc.data() as ClientDocument)
          }));
          done();
        },
        fail("clients")
      ),
      onSnapshot(
        query(collection(db, servicesPath(user.uid)), orderBy("name", "asc"), limit(100)),
        (snapshot) => {
          setState((current) => ({ ...current, servicesCount: snapshot.size }));
          done();
        },
        fail("services")
      ),
      onSnapshot(
        query(
          collection(db, appointmentsPath(user.uid)),
          where("date", ">=", todayStart),
          where("date", "<", tomorrowStart),
          orderBy("date", "asc")
        ),
        (snapshot) => {
          setState((current) => ({
            ...current,
            todayAppointments: snapshot.docs.map((appointmentDoc) => ({
              id: appointmentDoc.id,
              ...(appointmentDoc.data() as AppointmentDocument)
            }))
          }));
          done();
        },
        fail("today appointments")
      ),
      onSnapshot(
        query(
          collection(db, appointmentsPath(user.uid)),
          where("date", ">=", Timestamp.now()),
          orderBy("date", "asc"),
          limit(5)
        ),
        (snapshot) => {
          setState((current) => ({
            ...current,
            upcomingAppointments: snapshot.docs.map((appointmentDoc) => ({
              id: appointmentDoc.id,
              ...(appointmentDoc.data() as AppointmentDocument)
            }))
          }));
          done();
        },
        fail("upcoming appointments")
      ),
      onSnapshot(
        query(collection(db, treatmentPackagesPath(user.uid)), orderBy("createdAt", "desc"), limit(300)),
        (snapshot) => {
          setState((current) => ({
            ...current,
            packages: snapshot.docs.map((packageDoc) => ({
              id: packageDoc.id,
              ...(packageDoc.data() as TreatmentPackageDocument)
            }))
          }));
          done();
        },
        fail("packages")
      )
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  const businessName = state.profile?.businessName || "Beauty&Souls";
  const subtitle = profileSubtitle(state.profile);

  const activeToday = useMemo(
    () => state.todayAppointments.filter((appointment) => appointment.status !== "Annullato"),
    [state.todayAppointments]
  );
  const expectedToday = activeToday.reduce((total, appointment) => total + (appointment.price || 0), 0);
  const completedToday = activeToday
    .filter((appointment) => appointment.status === "Completato")
    .reduce((total, appointment) => total + (appointment.price || 0), 0);
  const nextAppointment =
    state.upcomingAppointments.find((appointment) => appointment.status !== "Annullato") || null;

  const recalls = useMemo(() => {
    const todayKey = localDateKey(new Date());
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 7);
    const limitKey = localDateKey(limitDate);
    return state.clients
      .filter((client) => client.nextRecallDate && client.nextRecallDate <= limitKey)
      .sort((a, b) => (a.nextRecallDate || "").localeCompare(b.nextRecallDate || ""))
      .slice(0, 4)
      .map((client) => ({
        client,
        overdue: Boolean(client.nextRecallDate && client.nextRecallDate < todayKey),
        today: client.nextRecallDate === todayKey
      }));
  }, [state.clients]);

  const packageSummary = useMemo(() => summarizeTreatmentPackages(state.packages), [state.packages]);
  const packagesToCheck = packageSummary.attention.slice(0, 4);

  const kpis = [
    { label: "Incasso previsto oggi", value: formatCurrency(expectedToday) },
    { label: "Già completato oggi", value: formatCurrency(completedToday) },
    { label: "Trattamenti oggi", value: String(activeToday.length) },
    { label: "Sedute pacchetto residue", value: String(packageSummary.remainingSessions) }
  ];

  const setupPending =
    !state.profile?.businessName || state.clients.length === 0 || state.servicesCount === 0;

  const membership = team?.memberships[0] ?? null;
  const hasOwnBusiness = Boolean(state.profile?.onboardingCompleted && state.profile?.businessName);
  const activeView = resolvePhoneView({
    requested: context,
    hasMembership: Boolean(membership),
    hasOwnBusiness
  });
  const showEmployee = Boolean(membership) && activeView === "employee" && !loading;

  if (showEmployee && membership) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-[430px] space-y-5 pb-4 animate-fade-up lg:max-w-3xl">
        <PendingInvitesBanner invites={team?.pendingInvites ?? []} onAccepted={() => void reloadTeam()} />
        <ViewSwitcher
          active="employee"
          ownMode={state.profile?.aestheticMode}
          membership={membership}
          pendingInvitesCount={team?.pendingInvites.length ?? 0}
          onSelect={selectContext}
          onCheckInvites={reloadTeam}
        />
        <EmployeeView membership={membership} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-[430px] space-y-5 pb-4 animate-fade-up lg:max-w-6xl">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-beauty-primary">
            Beauty&amp;Souls
          </p>
          {loading ? (
            <Skeleton className="mt-3 h-10 w-64 max-w-full" />
          ) : (
            <h1 className="mt-2 break-words text-[34px] font-black leading-[1.05] text-beauty-text sm:text-[42px]">
              {businessName}
            </h1>
          )}
          {subtitle ? (
            <p className="mt-3 text-[16px] leading-6 text-beauty-muted">{subtitle}</p>
          ) : (
            <p className="mt-3 text-[16px] leading-6 text-beauty-muted">
              Agenda, clienti e trattamenti in un unico posto.
            </p>
          )}
        </div>
        <Link
          href={routes.notifications}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-beauty-border/80 bg-beauty-elevated shadow-beauty-soft transition active:scale-95"
          aria-label="Apri notifiche"
        >
          <Bell aria-hidden="true" className="size-5 text-beauty-text" />
        </Link>
      </header>

      {error ? (
        <div className="rounded-[24px] border border-beauty-danger/30 bg-beauty-elevated p-4 text-[14px] text-beauty-danger">
          {error}
        </div>
      ) : null}

      <PendingInvitesBanner invites={team?.pendingInvites ?? []} onAccepted={() => void reloadTeam()} />

      <ViewSwitcher
        active="own"
        ownMode={state.profile?.aestheticMode}
        membership={membership}
        pendingInvitesCount={team?.pendingInvites.length ?? 0}
        onSelect={selectContext}
        onCheckInvites={reloadTeam}
      />

      {!loading && user && state.profile && !state.profile.onboardingCompleted && !state.profile.onboardingSkippedAt && !onboardingDismissed && !membership ? (
        <OnboardingWizard
          userId={user.uid}
          profile={state.profile}
          onDone={() => setOnboardingDismissed(true)}
        />
      ) : null}

      <nav
        aria-label="Sezioni principali"
        className="grid grid-cols-3 gap-1 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-2 shadow-beauty-soft lg:grid-cols-7"
      >
        {navItems.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={`flex min-h-12 items-center justify-center rounded-full px-2 text-center text-[15px] font-bold transition active:scale-[0.98] ${
              item.active
                ? "bg-beauty-primary text-white shadow-beauty"
                : "text-beauty-muted hover:text-beauty-text"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <section aria-label="Numeri di oggi" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading
          ? kpis.map((kpi) => <Skeleton key={kpi.label} className="h-36 w-full rounded-[28px]" />)
          : kpis.map((kpi) => (
              <article
                key={kpi.label}
                className="min-w-0 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft"
              >
                <p className="text-[15px] leading-5 text-beauty-muted">{kpi.label}</p>
                <p className="mt-4 break-words text-[32px] font-black leading-none text-beauty-text">
                  {kpi.value}
                </p>
              </article>
            ))}
      </section>

      <section className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
        <h2 className="text-[26px] font-black leading-tight text-beauty-text">Prossimo appuntamento</h2>
        {loading ? (
          <Skeleton className="mt-4 h-24 w-full rounded-[24px]" />
        ) : nextAppointment ? (
          <Link
            href={routes.appointments}
            className="mt-4 flex items-center gap-4 rounded-[24px] bg-beauty-card/85 p-4 transition active:scale-[0.99]"
          >
            <div className="grid size-16 shrink-0 place-items-center rounded-[22px] bg-beauty-primary text-[16px] font-black text-white shadow-beauty">
              {formatTime(nextAppointment.date)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[18px] font-bold text-beauty-text">
                {nextAppointment.clientNameSnapshot || "Cliente"}
              </p>
              <p className="mt-1 truncate text-[14px] text-beauty-muted">
                {formatDay(nextAppointment.date)} · {nextAppointment.serviceName || "Servizio"}
                {nextAppointment.room ? ` · ${nextAppointment.room}` : ""}
              </p>
            </div>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-beauty-muted" />
          </Link>
        ) : (
          <div className="mt-4 rounded-[24px] border border-dashed border-beauty-border bg-beauty-card/60 p-6 text-center">
            <p className="text-[20px] font-black text-beauty-text">Agenda libera</p>
            <p className="mt-2 text-[14px] leading-5 text-beauty-muted">
              Non ci sono appuntamenti futuri. Creane uno dalla tua agenda.
            </p>
            <Link
              href={routes.appointments}
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-beauty-primary px-5 text-[15px] font-bold text-white shadow-beauty transition active:scale-[0.98]"
            >
              Apri agenda
            </Link>
          </div>
        )}
      </section>

      <section className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
        <h2 className="text-[26px] font-black leading-tight text-beauty-text">Da fare ora</h2>
        <h3 className="mt-5 text-[19px] font-black text-beauty-text">Clienti da richiamare</h3>
        {loading ? (
          <Skeleton className="mt-4 h-28 w-full rounded-[24px]" />
        ) : recalls.length ? (
          <div className="mt-4 space-y-3">
            {recalls.map(({ client, overdue, today }) => {
              const whatsapp = whatsappRecallUrl(client, businessName);
              return (
                <article key={client.syncId || clientFullName(client)} className="rounded-[24px] bg-beauty-card/85 p-5">
                  <p className="text-[19px] font-black text-beauty-text">{clientFullName(client)}</p>
                  <p className="mt-2 text-[15px] leading-6 text-beauty-muted">
                    {overdue
                      ? `Richiamo scaduto il ${client.nextRecallDate}.`
                      : today
                        ? "Richiamo previsto per oggi."
                        : `Richiamo previsto il ${client.nextRecallDate}.`}
                  </p>
                  {whatsapp ? (
                    <a
                      href={whatsapp}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex min-h-11 items-center text-[16px] font-black text-beauty-primary"
                    >
                      Prepara richiamo WhatsApp
                    </a>
                  ) : (
                    <p className="mt-3 text-[14px] text-beauty-muted">
                      Telefono non inserito nella scheda cliente.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-[24px] bg-beauty-card/60 p-5 text-[15px] leading-6 text-beauty-muted">
            Nessun richiamo in scadenza nei prossimi 7 giorni. Quando imposti una data di richiamo
            nella scheda cliente, la trovi qui.
          </p>
        )}
      </section>

      <section className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[24px] font-black leading-tight text-beauty-text">Pacchetti da controllare</h2>
          <Link href={routes.studioPacchetti} className="shrink-0 text-[14px] font-black text-beauty-primary">
            Vedi tutti
          </Link>
        </div>
        {loading ? (
          <Skeleton className="mt-4 h-24 w-full rounded-[24px]" />
        ) : packagesToCheck.length ? (
          <div className="mt-4 space-y-3">
            {packagesToCheck.map((item) => {
              const status = packageStatus(item);
              const remaining = packageRemainingSessions(item);
              return (
                <Link key={item.id} href={routes.studioPacchetti} className="block rounded-[24px] bg-beauty-card/85 p-5 transition active:scale-[0.99]">
                  <p className="text-[18px] font-black text-beauty-text">{item.name}</p>
                  <p className="mt-2 text-[15px] leading-6 text-beauty-muted">
                    {item.clientNameSnapshot || "Cliente"} · {remaining} sedute residue ·{" "}
                    {status === "expired"
                      ? "scaduto"
                      : status === "expiring"
                        ? "in scadenza"
                        : remaining <= 2
                          ? "quasi esaurito"
                          : "da controllare"}
                  </p>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-[24px] bg-beauty-card/60 p-5 text-[15px] leading-6 text-beauty-muted">
            {state.packages.length
              ? "Nessun pacchetto in scadenza o quasi esaurito."
              : "Nessun pacchetto ancora. Creane uno da Studio → Pacchetti sedute e collegalo agli appuntamenti."}
          </p>
        )}
      </section>

      {setupPending && !loading ? (
        <section className="rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
          <h2 className="text-[22px] font-black text-beauty-text">Primi passi</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {!state.profile?.businessName ? (
              <Link href={routes.studioMioStudio} className="rounded-[24px] bg-beauty-card/85 p-4 font-bold text-beauty-text">
                Completa il profilo
              </Link>
            ) : null}
            {state.clients.length === 0 ? (
              <Link href={routes.clients} className="rounded-[24px] bg-beauty-card/85 p-4 font-bold text-beauty-text">
                Aggiungi il primo cliente
              </Link>
            ) : null}
            {state.servicesCount === 0 ? (
              <Link href={routes.services} className="rounded-[24px] bg-beauty-card/85 p-4 font-bold text-beauty-text">
                Crea il primo servizio
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
