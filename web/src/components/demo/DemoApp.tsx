"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  calculateDemoStats,
  createDemoState,
  DEMO_STORAGE_KEY,
  parseDemoState,
  type DemoAppointmentStatus,
  type DemoState
} from "@/lib/demo/demo-data";
import { routes } from "@/lib/constants/routes";

type DemoTab = "dashboard" | "agenda" | "clienti" | "statistiche";

const tabs: { id: DemoTab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "agenda", label: "Agenda" },
  { id: "clienti", label: "Clienti" },
  { id: "statistiche", label: "Statistiche" }
];

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}

export function DemoApp() {
  const [state, setState] = useState<DemoState>(() => createDemoState());
  const [tab, setTab] = useState<DemoTab>("dashboard");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [appointmentClient, setAppointmentClient] = useState("client-1");
  const [appointmentService, setAppointmentService] = useState("service-1");
  const [appointmentDate, setAppointmentDate] = useState(todayIso());
  const [appointmentTime, setAppointmentTime] = useState("12:00");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const saved = parseDemoState(window.localStorage.getItem(DEMO_STORAGE_KEY));
    if (saved) setState(saved);
  }, []);

  useEffect(() => {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const stats = useMemo(() => calculateDemoStats(state, todayIso()), [state]);
  const clientById = useMemo(() => new Map(state.clients.map((client) => [client.id, client])), [state.clients]);
  const serviceById = useMemo(() => new Map(state.services.map((service) => [service.id, service])), [state.services]);
  const sortedAppointments = useMemo(
    () => [...state.appointments].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [state.appointments]
  );

  function addClient(event: FormEvent) {
    event.preventDefault();
    if (!clientName.trim()) return;
    const id = `client-${Date.now()}`;
    setState((current) => ({
      ...current,
      clients: [...current.clients, { id, name: clientName.trim(), phone: clientPhone.trim(), notes: "" }]
    }));
    setAppointmentClient(id);
    setClientName("");
    setClientPhone("");
    setMessage("Cliente demo aggiunto e salvato su questo dispositivo.");
  }

  function addAppointment(event: FormEvent) {
    event.preventDefault();
    setState((current) => ({
      ...current,
      appointments: [
        ...current.appointments,
        {
          id: `appointment-${Date.now()}`,
          clientId: appointmentClient,
          serviceId: appointmentService,
          date: appointmentDate,
          time: appointmentTime,
          status: "Prenotato"
        }
      ]
    }));
    setMessage("Appuntamento demo creato.");
    setTab("agenda");
  }

  function updateStatus(id: string, status: DemoAppointmentStatus) {
    setState((current) => ({
      ...current,
      appointments: current.appointments.map((appointment) =>
        appointment.id === id ? { ...appointment, status } : appointment
      )
    }));
  }

  function resetDemo() {
    const fresh = createDemoState();
    setState(fresh);
    setAppointmentClient(fresh.clients[0].id);
    setAppointmentService(fresh.services[0].id);
    setMessage("Dati demo ripristinati.");
  }

  const inputClass =
    "h-12 w-full rounded-[14px] border border-beauty-border bg-beauty-surface px-4 text-beauty-text outline-none focus:border-beauty-primary";
  const cardClass = "rounded-beauty-lg border border-beauty-border bg-beauty-surface p-5 shadow-beauty-soft";

  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-4 pb-28 pt-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-beauty-primary">Preview demo</p>
          <h1 className="mt-1 text-3xl font-bold">NovaBeauty</h1>
          <p className="mt-2 max-w-xl text-beauty-muted">
            Stai provando l’interfaccia con dati di esempio salvati solo su questo dispositivo. Nessun dato reale e nessun Firebase vengono utilizzati.
          </p>
        </div>
        <Link className="rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold" href={routes.login}>
          Esci dalla demo
        </Link>
      </header>

      {message ? (
        <p className="mt-5 rounded-beauty border border-beauty-mint/40 bg-beauty-mint/10 px-4 py-3 text-sm font-medium" role="status">
          {message}
        </p>
      ) : null}

      <nav className="sticky top-3 z-10 mt-6 grid grid-cols-4 gap-1 rounded-full border border-beauty-border bg-beauty-surface/95 p-1 shadow-beauty-soft backdrop-blur" aria-label="Sezioni demo">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full px-2 py-2.5 text-sm font-semibold ${tab === item.id ? "bg-beauty-primary text-white" : "text-beauty-muted"}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "dashboard" ? (
        <section className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Appuntamenti oggi", stats.todayAppointments],
              ["Clienti", stats.totalClients],
              ["Completati", stats.completedAppointments],
              ["Incasso demo", money(stats.revenue)]
            ].map(([label, value]) => (
              <article key={label} className={cardClass}>
                <p className="text-sm text-beauty-muted">{label}</p>
                <p className="mt-2 text-3xl font-bold">{value}</p>
              </article>
            ))}
          </div>
          <article className={cardClass}>
            <h2 className="text-xl font-bold">Prossimi appuntamenti</h2>
            <div className="mt-4 space-y-3">
              {sortedAppointments.filter((item) => item.status !== "Annullato" && item.status !== "Completato").slice(0, 4).map((appointment) => (
                <div key={appointment.id} className="flex items-center justify-between gap-3 rounded-beauty bg-beauty-card px-4 py-3">
                  <div>
                    <p className="font-semibold">{clientById.get(appointment.clientId)?.name}</p>
                    <p className="text-sm text-beauty-muted">{serviceById.get(appointment.serviceId)?.name}</p>
                  </div>
                  <p className="text-right text-sm font-semibold">{appointment.date}<br />{appointment.time}</p>
                </div>
              ))}
            </div>
          </article>
        </section>
      ) : null}

      {tab === "agenda" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-3 sm:grid-cols-2`} onSubmit={addAppointment}>
            <h2 className="text-xl font-bold sm:col-span-2">Nuovo appuntamento demo</h2>
            <select className={inputClass} value={appointmentClient} onChange={(event) => setAppointmentClient(event.target.value)} aria-label="Cliente">
              {state.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
            <select className={inputClass} value={appointmentService} onChange={(event) => setAppointmentService(event.target.value)} aria-label="Servizio">
              {state.services.map((service) => <option key={service.id} value={service.id}>{service.name} · {money(service.price)}</option>)}
            </select>
            <input className={inputClass} type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required aria-label="Data" />
            <input className={inputClass} type="time" value={appointmentTime} onChange={(event) => setAppointmentTime(event.target.value)} required aria-label="Ora" />
            <button className="h-12 rounded-[15px] bg-beauty-primary font-semibold text-white sm:col-span-2" type="submit">Crea appuntamento</button>
          </form>
          <div className="space-y-3">
            {sortedAppointments.map((appointment) => (
              <article key={appointment.id} className={cardClass}>
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{clientById.get(appointment.clientId)?.name}</h3>
                    <p className="text-sm text-beauty-muted">{serviceById.get(appointment.serviceId)?.name} · {appointment.date} alle {appointment.time}</p>
                  </div>
                  <span className="h-fit rounded-full bg-beauty-secondary px-3 py-1 text-sm font-semibold">{appointment.status}</span>
                </div>
                {appointment.status !== "Completato" && appointment.status !== "Annullato" ? (
                  <div className="mt-4 flex gap-2">
                    <button type="button" className="rounded-full bg-beauty-mint px-4 py-2 font-semibold text-white" onClick={() => updateStatus(appointment.id, "Completato")}>Completa</button>
                    <button type="button" className="rounded-full border border-beauty-danger px-4 py-2 font-semibold text-beauty-danger" onClick={() => updateStatus(appointment.id, "Annullato")}>Annulla</button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "clienti" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-3 sm:grid-cols-2`} onSubmit={addClient}>
            <h2 className="text-xl font-bold sm:col-span-2">Nuovo cliente demo</h2>
            <input className={inputClass} value={clientName} onChange={(event) => setClientName(event.target.value)} placeholder="Nome e cognome" required />
            <input className={inputClass} value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} placeholder="Telefono" inputMode="tel" />
            <button className="h-12 rounded-[15px] bg-beauty-primary font-semibold text-white sm:col-span-2" type="submit">Aggiungi cliente</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {state.clients.map((client) => (
              <article key={client.id} className={cardClass}>
                <h3 className="font-bold">{client.name}</h3>
                <p className="mt-1 text-sm text-beauty-muted">{client.phone || "Telefono non inserito"}</p>
                {client.notes ? <p className="mt-3 text-sm">{client.notes}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "statistiche" ? (
        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          <article className={cardClass}><p className="text-beauty-muted">Incasso completato</p><p className="mt-2 text-3xl font-bold">{money(stats.revenue)}</p></article>
          <article className={cardClass}><p className="text-beauty-muted">Scontrino medio</p><p className="mt-2 text-3xl font-bold">{money(stats.averageTicket)}</p></article>
          <article className={cardClass}><p className="text-beauty-muted">Appuntamenti completati</p><p className="mt-2 text-3xl font-bold">{stats.completedAppointments}</p></article>
          <article className={`${cardClass} sm:col-span-3`}>
            <h2 className="text-xl font-bold">Servizi demo</h2>
            <div className="mt-4 space-y-3">
              {state.services.map((service) => (
                <div key={service.id} className="flex justify-between gap-3"><span>{service.name} · {service.durationMinutes} min</span><strong>{money(service.price)}</strong></div>
              ))}
            </div>
          </article>
        </section>
      ) : null}

      <button type="button" onClick={resetDemo} className="mt-8 rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold">
        Ripristina dati demo
      </button>
    </main>
  );
}
