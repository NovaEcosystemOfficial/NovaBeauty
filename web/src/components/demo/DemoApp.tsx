"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  adjustDemoStock,
  calculateDemoStats,
  createDemoState,
  DEMO_STORAGE_KEY,
  demoAppointmentStatuses,
  findDemoAppointmentConflict,
  getDemoClientsToRecall,
  getNextDemoAppointment,
  parseDemoState,
  searchDemoClients,
  whatsappReminderUrl,
  type DemoAppointment,
  type DemoAppointmentStatus,
  type DemoBusiness,
  type DemoState
} from "@/lib/demo/demo-data";
import { appointmentEndTime } from "@/lib/scheduling/appointment-conflicts";
import { routes } from "@/lib/constants/routes";

type DemoTab = "dashboard" | "agenda" | "clienti" | "servizi" | "magazzino" | "statistiche";
const tabs: { id: DemoTab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "agenda", label: "Agenda" },
  { id: "clienti", label: "Clienti" },
  { id: "servizi", label: "Servizi" },
  { id: "magazzino", label: "Magazzino" },
  { id: "statistiche", label: "Statistiche" }
];

const inputClass =
  "min-h-12 w-full rounded-[14px] border border-beauty-border bg-beauty-surface px-4 py-3 text-base text-beauty-text outline-none transition focus:border-beauty-primary focus:ring-2 focus:ring-beauty-ring/50";
const cardClass = "rounded-beauty-lg border border-beauty-border bg-beauty-surface p-5 shadow-beauty-soft";
const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-[15px] bg-beauty-primary px-5 py-3 font-semibold text-white shadow-beauty-soft transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-beauty-ring focus:ring-offset-2 active:translate-y-0";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold transition hover:border-beauty-primary focus:outline-none focus:ring-2 focus:ring-beauty-ring";

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function currentTime() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short" }).format(
    new Date(`${value}T12:00:00`)
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2 text-sm font-semibold">
      <span>{label}</span>
      {children}
    </label>
  );
}
function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-beauty border border-dashed border-beauty-border bg-beauty-card px-5 py-8 text-center">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-beauty-muted">{text}</p>
    </div>
  );
}

export function DemoApp() {
  const [state, setState] = useState<DemoState>(() => createDemoState());
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<DemoTab>("dashboard");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [businessName, setBusinessName] = useState(state.business.name);
  const [businessType, setBusinessType] = useState<DemoBusiness["type"]>(state.business.type);
  const [openingTime, setOpeningTime] = useState(state.business.openingTime);
  const [closingTime, setClosingTime] = useState(state.business.closingTime);

  const [clientSearch, setClientSearch] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientNotes, setClientNotes] = useState("");

  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [appointmentClient, setAppointmentClient] = useState("client-1");
  const [appointmentService, setAppointmentService] = useState("service-1");
  const [appointmentDate, setAppointmentDate] = useState(todayIso());
  const [appointmentTime, setAppointmentTime] = useState("12:00");
  const [appointmentNotes, setAppointmentNotes] = useState("");
  const [agendaDateFilter, setAgendaDateFilter] = useState("");
  const [agendaStatusFilter, setAgendaStatusFilter] = useState<"Tutti" | DemoAppointmentStatus>("Tutti");

  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [serviceDuration, setServiceDuration] = useState("60");
  const [servicePrice, setServicePrice] = useState("45");

  const [productName, setProductName] = useState("");
  const [productQuantity, setProductQuantity] = useState("5");
  const [productThreshold, setProductThreshold] = useState("2");
  const [productUnit, setProductUnit] = useState("pz");
  const [stockAmounts, setStockAmounts] = useState<Record<string, string>>({});

  useEffect(() => {
    const saved = parseDemoState(window.localStorage.getItem(DEMO_STORAGE_KEY));
    if (saved) {
      setState(saved);
      setBusinessName(saved.business.name);
      setBusinessType(saved.business.type);
      setOpeningTime(saved.business.openingTime);
      setClosingTime(saved.business.closingTime);
      setAppointmentClient(saved.clients[0]?.id ?? "");
      setAppointmentService(saved.services[0]?.id ?? "");
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  }, [hydrated, state]);

  const stats = useMemo(() => calculateDemoStats(state, todayIso()), [state]);
  const clientById = useMemo(() => new Map(state.clients.map((client) => [client.id, client])), [state.clients]);
  const serviceById = useMemo(() => new Map(state.services.map((service) => [service.id, service])), [state.services]);
  const sortedAppointments = useMemo(
    () => [...state.appointments].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [state.appointments]
  );
  const filteredAppointments = sortedAppointments.filter(
    (appointment) =>
      (!agendaDateFilter || appointment.date === agendaDateFilter) &&
      (agendaStatusFilter === "Tutti" || appointment.status === agendaStatusFilter)
  );
  const visibleClients = searchDemoClients(state.clients, clientSearch);
  const nextAppointment = getNextDemoAppointment(state, todayIso(), currentTime());
  const recalls = getDemoClientsToRecall(state, todayIso());
  const lowStock = state.products.filter((product) => product.quantity <= product.threshold);

  function announce(text: string) {
    setError("");
    setMessage(text);
  }
  function fail(text: string) {
    setMessage("");
    setError(text);
  }

  function completeOnboarding(event: FormEvent) {
    event.preventDefault();
    if (!businessName.trim()) return fail("Inserisci il nome del salone.");
    if (closingTime <= openingTime) return fail("L’orario di chiusura deve essere dopo l’apertura.");
    setState((current) => ({
      ...current,
      onboardingCompleted: true,
      business: {
        name: businessName.trim(),
        type: businessType,
        openingTime,
        closingTime
      }
    }));
    announce("Setup demo completato. Puoi modificarlo in qualsiasi momento dalla Dashboard.");
  }

  function addClient(event: FormEvent) {
    event.preventDefault();
    const name = clientName.trim();
    if (name.length < 2) return fail("Inserisci nome e cognome del cliente.");
    const duplicate = state.clients.some(
      (client) =>
        client.name.toLocaleLowerCase("it-IT") === name.toLocaleLowerCase("it-IT") &&
        clientPhone.trim() &&
        client.phone.replace(/\D/g, "") === clientPhone.replace(/\D/g, "")
    );
    if (duplicate) return fail("Questo cliente sembra già presente con lo stesso telefono.");
    const id = `client-${Date.now()}`;
    setState((current) => ({
      ...current,
      clients: [...current.clients, { id, name, phone: clientPhone.trim(), notes: clientNotes.trim() }]
    }));
    setAppointmentClient(id);
    setClientName("");
    setClientPhone("");
    setClientNotes("");
    announce("Cliente aggiunto e salvato su questo dispositivo.");
  }

  function resetAppointmentForm() {
    setEditingAppointmentId(null);
    setAppointmentDate(todayIso());
    setAppointmentTime("12:00");
    setAppointmentNotes("");
  }

  function saveAppointment(event: FormEvent) {
    event.preventDefault();
    const service = serviceById.get(appointmentService);
    if (!appointmentClient || !service) return fail("Seleziona cliente e servizio.");
    const end = appointmentEndTime(appointmentTime, service.durationMinutes);
    if (!end) return fail("Controlla l’orario dell’appuntamento.");
    if (appointmentTime < state.business.openingTime || end > state.business.closingTime) {
      return fail(
        `L’appuntamento deve rientrare nell’orario ${state.business.openingTime}–${state.business.closingTime}.`
      );
    }
    const conflict = findDemoAppointmentConflict(
      state,
      { date: appointmentDate, time: appointmentTime, serviceId: appointmentService },
      editingAppointmentId ?? undefined
    );
    if (conflict) {
      const conflictClient = clientById.get(conflict.clientId)?.name ?? "un altro cliente";
      const conflictService = serviceById.get(conflict.serviceId);
      return fail(
        `Orario occupato: ${conflictClient}, ${conflictService?.name ?? "servizio"} alle ${conflict.time}. Scegli un altro orario.`
      );
    }
    if (editingAppointmentId) {
      setState((current) => ({
        ...current,
        appointments: current.appointments.map((appointment) =>
          appointment.id === editingAppointmentId
            ? {
                ...appointment,
                clientId: appointmentClient,
                serviceId: appointmentService,
                date: appointmentDate,
                time: appointmentTime,
                notes: appointmentNotes.trim()
              }
            : appointment
        )
      }));
      announce("Appuntamento spostato/aggiornato senza conflitti.");
    } else {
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
            status: "Prenotato",
            notes: appointmentNotes.trim()
          }
        ]
      }));
      announce("Appuntamento creato. Puoi confermarlo o preparare il promemoria WhatsApp.");
    }
    resetAppointmentForm();
  }

  function editAppointment(appointment: DemoAppointment) {
    setEditingAppointmentId(appointment.id);
    setAppointmentClient(appointment.clientId);
    setAppointmentService(appointment.serviceId);
    setAppointmentDate(appointment.date);
    setAppointmentTime(appointment.time);
    setAppointmentNotes(appointment.notes);
    setTab("agenda");
    announce("Modifica appuntamento: cambia data, ora, cliente o servizio e salva.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateStatus(id: string, status: DemoAppointmentStatus) {
    setState((current) => ({
      ...current,
      appointments: current.appointments.map((appointment) =>
        appointment.id === id ? { ...appointment, status } : appointment
      )
    }));
    announce(`Stato aggiornato: ${status}.`);
  }

  function saveService(event: FormEvent) {
    event.preventDefault();
    const duration = Number(serviceDuration);
    const price = Number(servicePrice.replace(",", "."));
    if (serviceName.trim().length < 2) return fail("Inserisci il nome del servizio.");
    if (!Number.isFinite(duration) || duration < 5 || duration > 480) {
      return fail("La durata deve essere tra 5 e 480 minuti.");
    }
    if (!Number.isFinite(price) || price < 0 || price > 10000) return fail("Inserisci un prezzo valido.");
    if (editingServiceId) {
      setState((current) => ({
        ...current,
        services: current.services.map((service) =>
          service.id === editingServiceId
            ? { ...service, name: serviceName.trim(), durationMinutes: Math.round(duration), price }
            : service
        )
      }));
      announce("Servizio aggiornato. Agenda e statistiche demo usano i nuovi valori.");
    } else {
      const id = `service-${Date.now()}`;
      setState((current) => ({
        ...current,
        services: [
          ...current.services,
          { id, name: serviceName.trim(), durationMinutes: Math.round(duration), price }
        ]
      }));
      setAppointmentService(id);
      announce("Servizio aggiunto al listino demo.");
    }
    setEditingServiceId(null);
    setServiceName("");
    setServiceDuration("60");
    setServicePrice("45");
  }

  function addProduct(event: FormEvent) {
    event.preventDefault();
    const quantity = Number(productQuantity);
    const threshold = Number(productThreshold);
    if (productName.trim().length < 2) return fail("Inserisci il nome del prodotto.");
    if (!Number.isInteger(quantity) || quantity < 0 || !Number.isInteger(threshold) || threshold < 0) {
      return fail("Quantità e soglia devono essere numeri interi non negativi.");
    }
    setState((current) => ({
      ...current,
      products: [
        ...current.products,
        {
          id: `product-${Date.now()}`,
          name: productName.trim(),
          quantity,
          threshold,
          unit: productUnit.trim() || "pz"
        }
      ]
    }));
    setProductName("");
    announce("Prodotto aggiunto al magazzino demo.");
  }

  function changeStock(productId: string, direction: 1 | -1) {
    const amount = Number(stockAmounts[productId] ?? "1");
    if (!Number.isInteger(amount) || amount <= 0) return fail("Inserisci una quantità intera maggiore di zero.");
    const next = adjustDemoStock(state, productId, amount * direction);
    if (!next) return fail("Scarico non possibile: quantità insufficiente in magazzino.");
    setState(next);
    announce(direction > 0 ? "Carico registrato." : "Scarico registrato.");
  }

  function resetDemo() {
    const fresh = createDemoState();
    fresh.onboardingCompleted = true;
    fresh.business = state.business;
    setState(fresh);
    setAppointmentClient(fresh.clients[0].id);
    setAppointmentService(fresh.services[0].id);
    resetAppointmentForm();
    announce("Dati demo ripristinati, mantenendo il setup del salone.");
  }

  function appointmentCard(appointment: DemoAppointment, compact = false) {
    const client = clientById.get(appointment.clientId);
    const service = serviceById.get(appointment.serviceId);
    if (!client || !service) return null;
    const end = appointmentEndTime(appointment.time, service.durationMinutes);
    const whatsapp = whatsappReminderUrl(client, appointment, service, state.business.name);
    const open = appointment.status === "Prenotato" || appointment.status === "Confermato";
    return (
      <article key={appointment.id} className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">{client.name}</h3>
            <p className="mt-1 text-sm text-beauty-muted">
              {service.name} · {formatDate(appointment.date)} · {appointment.time}
              {end ? `–${end}` : ""} · {money(service.price)}
            </p>
            {appointment.notes ? <p className="mt-2 text-sm">{appointment.notes}</p> : null}
          </div>
          <span className="rounded-full bg-beauty-secondary px-3 py-1 text-sm font-semibold">{appointment.status}</span>
        </div>
        {!compact ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {appointment.status === "Prenotato" ? (
              <button type="button" className={secondaryButton} onClick={() => updateStatus(appointment.id, "Confermato")}>
                Conferma
              </button>
            ) : null}
            {open ? (
              <>
                <button type="button" className={secondaryButton} onClick={() => editAppointment(appointment)}>
                  Sposta / modifica
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-beauty-mint px-4 py-2 font-semibold text-white focus:outline-none focus:ring-2 focus:ring-beauty-ring"
                  onClick={() => updateStatus(appointment.id, "Completato")}
                >
                  Completa
                </button>
                <button type="button" className={secondaryButton} onClick={() => updateStatus(appointment.id, "Non presentato")}>
                  Non presentato
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-danger px-4 py-2 font-semibold text-beauty-danger focus:outline-none focus:ring-2 focus:ring-beauty-danger/40"
                  onClick={() => updateStatus(appointment.id, "Annullato")}
                >
                  Annulla
                </button>
              </>
            ) : null}
            {whatsapp && open ? (
              <a className={secondaryButton} href={whatsapp} target="_blank" rel="noreferrer">
                Promemoria WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-beauty-primary">Preview demo</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{state.business.name}</h1>
          <p className="mt-2 max-w-2xl text-beauty-muted">
            {state.business.type} · {state.business.openingTime}–{state.business.closingTime}. Dati di esempio salvati solo su questo dispositivo: nessun dato reale, nessun Firebase, nessun invio automatico.
          </p>
        </div>
        <Link className={secondaryButton} href={routes.login}>
          Esci dalla demo
        </Link>
      </header>

      {message ? (
        <p className="mt-5 rounded-beauty border border-beauty-mint/40 bg-beauty-mint/10 px-4 py-3 font-medium" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-5 rounded-beauty border border-beauty-danger/40 bg-beauty-danger/10 px-4 py-3 font-medium" role="alert">
          {error}
        </p>
      ) : null}

      {!state.onboardingCompleted ? (
        <section className={`${cardClass} mt-6`} aria-labelledby="setup-title">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-beauty-primary">Setup guidato · 1 minuto</p>
          <h2 id="setup-title" className="mt-2 text-2xl font-bold">Configura il tuo salone demo</h2>
          <p className="mt-2 text-beauty-muted">
            Nome, tipo attività e orari servono a rendere agenda, conflitti e promemoria realistici. Potrai cambiarli dopo.
          </p>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={completeOnboarding}>
            <Field label="Nome salone">
              <input className={inputClass} value={businessName} onChange={(event) => setBusinessName(event.target.value)} required />
            </Field>
            <Field label="Tipo attività">
              <select className={inputClass} value={businessType} onChange={(event) => setBusinessType(event.target.value as DemoBusiness["type"])}>
                <option>Centro estetico</option>
                <option>Parrucchiere</option>
                <option>Barber shop</option>
              </select>
            </Field>
            <Field label="Apertura">
              <input className={inputClass} type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required />
            </Field>
            <Field label="Chiusura">
              <input className={inputClass} type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required />
            </Field>
            <button className={`${primaryButton} sm:col-span-2`} type="submit">
              Inizia a usare NovaBeauty demo
            </button>
          </form>
        </section>
      ) : null}

      <nav
        className="sticky top-3 z-10 mt-6 grid grid-cols-3 gap-1 rounded-beauty-lg border border-beauty-border bg-beauty-surface/95 p-1 shadow-beauty-soft backdrop-blur sm:grid-cols-6"
        aria-label="Sezioni demo"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-full px-2 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-beauty-ring ${
              tab === item.id ? "bg-beauty-primary text-white" : "text-beauty-muted"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "dashboard" ? (
        <section className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Incasso previsto oggi", money(stats.expectedToday)],
              ["Già completato oggi", money(stats.completedTodayRevenue)],
              ["Appuntamenti oggi", String(stats.todayAppointments)],
              ["Prodotti sotto scorta", String(stats.lowStockCount)]
            ].map(([label, value]) => (
              <article key={label} className={cardClass}>
                <p className="text-sm text-beauty-muted">{label}</p>
                <p className="mt-2 text-3xl font-bold">{value}</p>
              </article>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <article className={cardClass}>
              <h2 className="text-xl font-bold">Prossimo appuntamento</h2>
              <div className="mt-4">
                {nextAppointment ? appointmentCard(nextAppointment) : <EmptyState title="Agenda libera" text="Non ci sono appuntamenti futuri. Creane uno dalla sezione Agenda." />}
              </div>
            </article>
            <article className={cardClass}>
              <h2 className="text-xl font-bold">Da fare ora</h2>
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="font-semibold">Clienti da richiamare</h3>
                  {recalls.length ? (
                    <ul className="mt-2 space-y-2">
                      {recalls.slice(0, 4).map(({ client, reason }) => (
                        <li key={client.id} className="rounded-beauty bg-beauty-card px-4 py-3">
                          <strong>{client.name}</strong>
                          <span className="block text-sm text-beauty-muted">{reason}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-beauty-muted">Nessun richiamo urgente.</p>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">Magazzino</h3>
                  {lowStock.length ? (
                    <ul className="mt-2 space-y-2">
                      {lowStock.map((product) => (
                        <li key={product.id} className="rounded-beauty bg-beauty-danger/10 px-4 py-3 text-sm">
                          <strong>{product.name}</strong>: {product.quantity} {product.unit}, soglia {product.threshold}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-beauty-muted">Scorte sopra soglia.</p>
                  )}
                </div>
              </div>
            </article>
          </div>

          <details className={cardClass}>
            <summary className="min-h-11 cursor-pointer font-bold">Modifica setup salone</summary>
            <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={completeOnboarding}>
              <Field label="Nome salone"><input className={inputClass} value={businessName} onChange={(event) => setBusinessName(event.target.value)} required /></Field>
              <Field label="Tipo attività">
                <select className={inputClass} value={businessType} onChange={(event) => setBusinessType(event.target.value as DemoBusiness["type"])}>
                  <option>Centro estetico</option><option>Parrucchiere</option><option>Barber shop</option>
                </select>
              </Field>
              <Field label="Apertura"><input className={inputClass} type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required /></Field>
              <Field label="Chiusura"><input className={inputClass} type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required /></Field>
              <button className={`${primaryButton} sm:col-span-2`} type="submit">Salva setup</button>
            </form>
          </details>
        </section>
      ) : null}

      {tab === "agenda" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-4 sm:grid-cols-2`} onSubmit={saveAppointment}>
            <div className="sm:col-span-2">
              <h2 className="text-xl font-bold">{editingAppointmentId ? "Sposta / modifica appuntamento" : "Nuovo appuntamento"}</h2>
              <p className="mt-1 text-sm text-beauty-muted">NovaBeauty controlla durata, orari di apertura e conflitti prima di salvare.</p>
            </div>
            <Field label="Cliente">
              <select className={inputClass} value={appointmentClient} onChange={(event) => setAppointmentClient(event.target.value)} required>
                {state.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </Field>
            <Field label="Servizio">
              <select className={inputClass} value={appointmentService} onChange={(event) => setAppointmentService(event.target.value)} required>
                {state.services.map((service) => (
                  <option key={service.id} value={service.id}>{service.name} · {service.durationMinutes} min · {money(service.price)}</option>
                ))}
              </select>
            </Field>
            <Field label="Data"><input className={inputClass} type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required /></Field>
            <Field label="Ora inizio"><input className={inputClass} type="time" value={appointmentTime} onChange={(event) => setAppointmentTime(event.target.value)} required /></Field>
            <div className="sm:col-span-2">
              <Field label="Note interne">
                <input className={inputClass} value={appointmentNotes} onChange={(event) => setAppointmentNotes(event.target.value)} placeholder="Es. allergie, preferenze, formula colore" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className={primaryButton} type="submit">{editingAppointmentId ? "Salva spostamento" : "Crea appuntamento"}</button>
              {editingAppointmentId ? <button className={secondaryButton} type="button" onClick={resetAppointmentForm}>Annulla modifica</button> : null}
            </div>
          </form>

          <div className={`${cardClass} grid gap-4 sm:grid-cols-3`}>
            <Field label="Filtra per giorno">
              <input className={inputClass} type="date" value={agendaDateFilter} onChange={(event) => setAgendaDateFilter(event.target.value)} />
            </Field>
            <Field label="Filtra per stato">
              <select className={inputClass} value={agendaStatusFilter} onChange={(event) => setAgendaStatusFilter(event.target.value as "Tutti" | DemoAppointmentStatus)}>
                <option>Tutti</option>
                {demoAppointmentStatuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </Field>
            <div className="flex items-end gap-2">
              <button className={secondaryButton} type="button" onClick={() => setAgendaDateFilter(todayIso())}>Oggi</button>
              <button className={secondaryButton} type="button" onClick={() => { setAgendaDateFilter(""); setAgendaStatusFilter("Tutti"); }}>Mostra tutti</button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredAppointments.length ? filteredAppointments.map((appointment) => appointmentCard(appointment)) : (
              <EmptyState title="Nessun appuntamento" text="Prova a cambiare giorno o stato, oppure crea un nuovo appuntamento." />
            )}
          </div>
        </section>
      ) : null}

      {tab === "clienti" ? (
        <section className="mt-6 space-y-5">
          <div className={cardClass}>
            <Field label="Cerca cliente per nome, telefono o nota">
              <input className={inputClass} type="search" value={clientSearch} onChange={(event) => setClientSearch(event.target.value)} placeholder="Es. Giulia, 333, pelle sensibile" />
            </Field>
          </div>
          <form className={`${cardClass} grid gap-4 sm:grid-cols-2`} onSubmit={addClient}>
            <h2 className="text-xl font-bold sm:col-span-2">Nuovo cliente</h2>
            <Field label="Nome e cognome"><input className={inputClass} value={clientName} onChange={(event) => setClientName(event.target.value)} autoComplete="name" required /></Field>
            <Field label="Telefono WhatsApp"><input className={inputClass} value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} inputMode="tel" autoComplete="tel" placeholder="333 123 4567" /></Field>
            <div className="sm:col-span-2">
              <Field label="Note utili"><input className={inputClass} value={clientNotes} onChange={(event) => setClientNotes(event.target.value)} placeholder="Preferenze, allergie, formula, frequenza" /></Field>
            </div>
            <button className={`${primaryButton} sm:col-span-2`} type="submit">Aggiungi cliente</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleClients.length ? visibleClients.map((client) => {
              const clientAppointments = state.appointments.filter((appointment) => appointment.clientId === client.id);
              const completed = clientAppointments.filter((appointment) => appointment.status === "Completato");
              const noShows = clientAppointments.filter((appointment) => appointment.status === "Non presentato").length;
              const lastVisit = completed.map((appointment) => appointment.date).sort().at(-1);
              return (
                <article key={client.id} className={cardClass}>
                  <h3 className="text-lg font-bold">{client.name}</h3>
                  <p className="mt-1 text-sm text-beauty-muted">{client.phone || "Telefono non inserito"}</p>
                  {client.notes ? <p className="mt-3 text-sm">{client.notes}</p> : null}
                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    <span className="rounded-full bg-beauty-card px-3 py-1">{completed.length} visite completate</span>
                    <span className="rounded-full bg-beauty-card px-3 py-1">{lastVisit ? `Ultima: ${formatDate(lastVisit)}` : "Nessuna visita"}</span>
                    {noShows ? <span className="rounded-full bg-beauty-danger/10 px-3 py-1 font-semibold text-beauty-danger">{noShows} no-show</span> : null}
                  </div>
                </article>
              );
            }) : <EmptyState title="Nessun cliente trovato" text="Controlla la ricerca oppure aggiungi un nuovo cliente." />}
          </div>
        </section>
      ) : null}

      {tab === "servizi" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-4 sm:grid-cols-3`} onSubmit={saveService}>
            <h2 className="text-xl font-bold sm:col-span-3">{editingServiceId ? "Modifica servizio" : "Nuovo servizio"}</h2>
            <Field label="Nome"><input className={inputClass} value={serviceName} onChange={(event) => setServiceName(event.target.value)} placeholder="Es. Balayage" required /></Field>
            <Field label="Durata (minuti)"><input className={inputClass} type="number" min="5" max="480" step="5" value={serviceDuration} onChange={(event) => setServiceDuration(event.target.value)} required /></Field>
            <Field label="Prezzo (€)"><input className={inputClass} type="number" min="0" step="0.50" value={servicePrice} onChange={(event) => setServicePrice(event.target.value)} required /></Field>
            <div className="flex flex-wrap gap-2 sm:col-span-3">
              <button className={primaryButton} type="submit">{editingServiceId ? "Salva servizio" : "Aggiungi servizio"}</button>
              {editingServiceId ? (
                <button className={secondaryButton} type="button" onClick={() => { setEditingServiceId(null); setServiceName(""); }}>Annulla modifica</button>
              ) : null}
            </div>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {state.services.map((service) => (
              <article key={service.id} className={cardClass}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">{service.name}</h3>
                    <p className="mt-1 text-sm text-beauty-muted">{service.durationMinutes} minuti</p>
                  </div>
                  <strong className="text-xl">{money(service.price)}</strong>
                </div>
                <button
                  className={`${secondaryButton} mt-4`}
                  type="button"
                  onClick={() => {
                    setEditingServiceId(service.id);
                    setServiceName(service.name);
                    setServiceDuration(String(service.durationMinutes));
                    setServicePrice(String(service.price));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Modifica prezzo / durata
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "magazzino" ? (
        <section className="mt-6 space-y-5">
          {lowStock.length ? (
            <p className="rounded-beauty border border-beauty-danger/40 bg-beauty-danger/10 px-4 py-3 font-medium" role="alert">
              Attenzione: {lowStock.length} prodott{lowStock.length === 1 ? "o è" : "i sono"} sotto la soglia minima.
            </p>
          ) : null}
          <form className={`${cardClass} grid gap-4 sm:grid-cols-2 lg:grid-cols-4`} onSubmit={addProduct}>
            <h2 className="text-xl font-bold sm:col-span-2 lg:col-span-4">Nuovo prodotto</h2>
            <Field label="Nome"><input className={inputClass} value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="Es. Guanti monouso" required /></Field>
            <Field label="Quantità"><input className={inputClass} type="number" min="0" step="1" value={productQuantity} onChange={(event) => setProductQuantity(event.target.value)} required /></Field>
            <Field label="Soglia alert"><input className={inputClass} type="number" min="0" step="1" value={productThreshold} onChange={(event) => setProductThreshold(event.target.value)} required /></Field>
            <Field label="Unità"><input className={inputClass} value={productUnit} onChange={(event) => setProductUnit(event.target.value)} placeholder="pz, tubetti, ml" /></Field>
            <button className={`${primaryButton} sm:col-span-2 lg:col-span-4`} type="submit">Aggiungi prodotto</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {state.products.map((product) => {
              const isLow = product.quantity <= product.threshold;
              return (
                <article key={product.id} className={`${cardClass} ${isLow ? "border-beauty-danger/50" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold">{product.name}</h3>
                      <p className="mt-1 text-sm text-beauty-muted">Soglia minima: {product.threshold} {product.unit}</p>
                    </div>
                    <p className={`text-3xl font-bold ${isLow ? "text-beauty-danger" : ""}`}>
                      {product.quantity}<span className="ml-1 text-sm font-semibold">{product.unit}</span>
                    </p>
                  </div>
                  {isLow ? <p className="mt-3 font-semibold text-beauty-danger">Da riordinare</p> : null}
                  <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2">
                    <label className="sr-only" htmlFor={`stock-${product.id}`}>Quantità movimento {product.name}</label>
                    <input
                      id={`stock-${product.id}`}
                      className={inputClass}
                      type="number"
                      min="1"
                      step="1"
                      value={stockAmounts[product.id] ?? "1"}
                      onChange={(event) => setStockAmounts((current) => ({ ...current, [product.id]: event.target.value }))}
                    />
                    <button className={secondaryButton} type="button" onClick={() => changeStock(product.id, 1)}>Carico</button>
                    <button className={secondaryButton} type="button" onClick={() => changeStock(product.id, -1)}>Scarico</button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === "statistiche" ? (
        <section className="mt-6 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className={cardClass}><p className="text-beauty-muted">Incasso completato</p><p className="mt-2 text-3xl font-bold">{money(stats.revenue)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Previsto totale</p><p className="mt-2 text-3xl font-bold">{money(stats.expectedRevenue)}</p><p className="mt-1 text-sm text-beauty-muted">Completato + prenotato/confermato</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Scontrino medio</p><p className="mt-2 text-3xl font-bold">{money(stats.averageTicket)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">No-show</p><p className="mt-2 text-3xl font-bold">{stats.noShowCount}</p><p className="mt-1 text-sm text-beauty-muted">{Math.round(stats.noShowRate * 100)}% degli appuntamenti conclusi</p></article>
          </div>
          <article className={cardClass}>
            <h2 className="text-xl font-bold">Servizio più richiesto</h2>
            {stats.topService?.service ? (
              <p className="mt-3 text-lg">
                <strong>{stats.topService.service.name}</strong> · {stats.topService.count} completat{stats.topService.count === 1 ? "o" : "i"} · {money(stats.topService.revenue)}
              </p>
            ) : (
              <p className="mt-3 text-beauty-muted">Completa un appuntamento per vedere il servizio top.</p>
            )}
          </article>
          <article className={cardClass}>
            <h2 className="text-xl font-bold">Lettura rapida</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-beauty-muted">
              <li>Oggi hai previsto {money(stats.expectedToday)} e completato {money(stats.completedTodayRevenue)}.</li>
              <li>Hai {recalls.length} clienti da richiamare e {lowStock.length} prodotti da controllare.</li>
              <li>I no-show non vengono conteggiati come incasso previsto.</li>
            </ul>
          </article>
        </section>
      ) : null}

      <div className="mt-10 flex flex-wrap gap-2">
        <button type="button" onClick={resetDemo} className={secondaryButton}>Ripristina dati demo</button>
        <button type="button" onClick={() => setTab("agenda")} className={primaryButton}>Vai all’agenda</button>
      </div>
    </main>
  );
}
